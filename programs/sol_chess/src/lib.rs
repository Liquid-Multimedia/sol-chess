use anchor_lang::prelude::*;
use anchor_lang::system_program;

declare_id!("4HHeWBmKvX6JyrY3YaUFE89soiVn6BQap2DaNwfQhTC1");

/// Sol Chess - On-chain escrow program for chess wagers & tournaments
/// 
/// === 1v1 WAGER MATCHES ===
/// 1. Player A creates a match (create_match) - deposits wager into PDA vault
/// 2. Player B joins (join_match) - deposits matching wager
/// 3. Game plays off-chain (validated by both clients)
/// 4. Winner claims pot (claim_victory) - 5% fee per player (10% total)
/// 5. Draw returns wagers minus 1% fee each (declare_draw)
/// 6. Cancel before opponent joins gives full refund (cancel_match)
///
/// === TOURNAMENTS ===
/// 1. Authority creates tournament (create_tournament) - sets bracket size
/// 2. Players register (register_tournament) - deposit 0.2 SOL entry fee
/// 3. Each round winner is reported (advance_round) - updates bracket
/// 4. Champion claims prize pool (claim_tournament_prize)
/// 5. Cancel + refund if bracket doesn't fill (cancel_tournament / refund_tournament_entry)

// Fee constants
const MATCH_FEE_BPS: u64 = 500;       // 5% per player = 500 basis points
const DRAW_FEE_BPS: u64 = 100;         // 1% per player on draws
const TOURNAMENT_ENTRY: u64 = 200_000_000; // 0.2 SOL in lamports
const MAX_PLAYERS: usize = 32;

#[program]
pub mod sol_chess {
    use super::*;

    // ================================================================
    // 1v1 WAGER MATCH INSTRUCTIONS
    // ================================================================

    /// Create a new chess match and deposit the wager
    pub fn create_match(
        ctx: Context<CreateMatch>,
        match_id: u64,
        wager_lamports: u64,
        time_control: u32,
    ) -> Result<()> {
        require!(wager_lamports >= 10_000, SolChessError::WagerTooSmall);
        require!(wager_lamports <= 10_000_000_000, SolChessError::WagerTooLarge);
        require!(time_control >= 60 && time_control <= 3600, SolChessError::InvalidTimeControl);

        let match_account = &mut ctx.accounts.match_account;
        match_account.match_id = match_id;
        match_account.player_white = ctx.accounts.player.key();
        match_account.player_black = Pubkey::default();
        match_account.wager_lamports = wager_lamports;
        match_account.time_control = time_control;
        match_account.status = MatchStatus::WaitingForOpponent;
        match_account.winner = Pubkey::default();
        match_account.created_at = Clock::get()?.unix_timestamp;
        match_account.started_at = 0;
        match_account.ended_at = 0;
        match_account.total_moves = 0;
        match_account.bump = ctx.bumps.match_account;
        match_account.vault_bump = ctx.bumps.vault;

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.player.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            wager_lamports,
        )?;

        emit!(MatchCreated {
            match_id,
            player_white: ctx.accounts.player.key(),
            wager_lamports,
            time_control,
        });

        Ok(())
    }

    /// Join an existing match and deposit the matching wager
    pub fn join_match(ctx: Context<JoinMatch>) -> Result<()> {
        let match_account = &mut ctx.accounts.match_account;

        require!(
            match_account.status == MatchStatus::WaitingForOpponent,
            SolChessError::MatchNotJoinable
        );
        require!(
            ctx.accounts.player.key() != match_account.player_white,
            SolChessError::CannotPlayYourself
        );

        match_account.player_black = ctx.accounts.player.key();
        match_account.status = MatchStatus::InProgress;
        match_account.started_at = Clock::get()?.unix_timestamp;

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.player.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                },
            ),
            match_account.wager_lamports,
        )?;

        emit!(MatchStarted {
            match_id: match_account.match_id,
            player_white: match_account.player_white,
            player_black: ctx.accounts.player.key(),
            total_pot: match_account.wager_lamports * 2,
        });

        Ok(())
    }

    /// Claim victory — winner receives pot minus 5% fee per player (10% total)
    pub fn claim_victory(
        ctx: Context<ClaimVictory>,
        final_move_count: u16,
    ) -> Result<()> {
        let match_account = &mut ctx.accounts.match_account;

        require!(
            match_account.status == MatchStatus::InProgress,
            SolChessError::MatchNotInProgress
        );

        let claimer = ctx.accounts.claimer.key();
        require!(
            claimer == match_account.player_white || claimer == match_account.player_black,
            SolChessError::NotAPlayer
        );

        // 5% fee from EACH player's wager = 10% total from pot
        let fee_per_player = match_account.wager_lamports * MATCH_FEE_BPS / 10_000;
        let total_fee = fee_per_player * 2;
        let total_pot = match_account.wager_lamports * 2;
        let winner_payout = total_pot - total_fee;

        match_account.status = MatchStatus::Completed;
        match_account.winner = claimer;
        match_account.ended_at = Clock::get()?.unix_timestamp;
        match_account.total_moves = final_move_count;

        // Transfer winnings from vault to winner
        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= winner_payout;
        **ctx.accounts.claimer.to_account_info().try_borrow_mut_lamports()? += winner_payout;

        // Transfer platform fee to treasury
        let remaining = ctx.accounts.vault.to_account_info().lamports();
        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= remaining;
        **ctx.accounts.treasury.to_account_info().try_borrow_mut_lamports()? += remaining;

        emit!(MatchCompleted {
            match_id: match_account.match_id,
            winner: claimer,
            payout: winner_payout,
            total_moves: final_move_count,
        });

        Ok(())
    }

    /// Declare a draw — both players refunded minus 1% fee each
    pub fn declare_draw(ctx: Context<DeclareDraw>) -> Result<()> {
        let match_account = &mut ctx.accounts.match_account;

        require!(
            match_account.status == MatchStatus::InProgress,
            SolChessError::MatchNotInProgress
        );

        let declarer = ctx.accounts.declarer.key();
        require!(
            declarer == match_account.player_white || declarer == match_account.player_black,
            SolChessError::NotAPlayer
        );

        match_account.status = MatchStatus::Draw;
        match_account.ended_at = Clock::get()?.unix_timestamp;

        let fee_per_player = match_account.wager_lamports * DRAW_FEE_BPS / 10_000;
        let refund = match_account.wager_lamports - fee_per_player;

        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= refund;
        **ctx.accounts.player_white_account.to_account_info().try_borrow_mut_lamports()? += refund;

        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= refund;
        **ctx.accounts.player_black_account.to_account_info().try_borrow_mut_lamports()? += refund;

        let remaining = ctx.accounts.vault.to_account_info().lamports();
        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= remaining;
        **ctx.accounts.treasury.to_account_info().try_borrow_mut_lamports()? += remaining;

        emit!(MatchDraw {
            match_id: match_account.match_id,
        });

        Ok(())
    }

    /// Cancel a match before opponent joins — full refund
    pub fn cancel_match(ctx: Context<CancelMatch>) -> Result<()> {
        let match_account = &mut ctx.accounts.match_account;

        require!(
            match_account.status == MatchStatus::WaitingForOpponent,
            SolChessError::MatchAlreadyStarted
        );
        require!(
            ctx.accounts.player.key() == match_account.player_white,
            SolChessError::NotMatchCreator
        );

        match_account.status = MatchStatus::Cancelled;

        let refund = match_account.wager_lamports;
        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= refund;
        **ctx.accounts.player.to_account_info().try_borrow_mut_lamports()? += refund;

        emit!(MatchCancelled {
            match_id: match_account.match_id,
        });

        Ok(())
    }

    // ================================================================
    // TOURNAMENT INSTRUCTIONS
    // ================================================================

    /// Create a new tournament — called by platform authority
    /// bracket_size must be 8, 16, or 32
    pub fn create_tournament(
        ctx: Context<CreateTournament>,
        tournament_id: u64,
        bracket_size: u8,
    ) -> Result<()> {
        require!(
            bracket_size == 8 || bracket_size == 16 || bracket_size == 32,
            SolChessError::InvalidBracketSize
        );

        // Winner-takes-all prize structure
        let prize = match bracket_size {
            8  => 1_000_000_000,   // 1.0 SOL
            16 => 2_000_000_000,   // 2.0 SOL
            32 => 5_000_000_000,   // 5.0 SOL
            _  => return Err(SolChessError::InvalidBracketSize.into()),
        };

        let tournament = &mut ctx.accounts.tournament;
        tournament.tournament_id = tournament_id;
        tournament.authority = ctx.accounts.authority.key();
        tournament.bracket_size = bracket_size;
        tournament.entry_fee = TOURNAMENT_ENTRY;
        tournament.prize_lamports = prize;
        tournament.registered_count = 0;
        tournament.current_round = 0;
        tournament.total_rounds = match bracket_size {
            8  => 3,
            16 => 4,
            32 => 5,
            _  => 0,
        };
        tournament.status = TournamentStatus::Registration;
        tournament.champion = Pubkey::default();
        tournament.created_at = Clock::get()?.unix_timestamp;
        tournament.started_at = 0;
        tournament.ended_at = 0;
        tournament.players = [Pubkey::default(); MAX_PLAYERS];
        tournament.bracket_winners = [Pubkey::default(); MAX_PLAYERS];
        tournament.bump = ctx.bumps.tournament;
        tournament.vault_bump = ctx.bumps.tournament_vault;

        emit!(TournamentCreated {
            tournament_id,
            bracket_size,
            entry_fee: TOURNAMENT_ENTRY,
            prize,
        });

        Ok(())
    }

    /// Register for a tournament — deposits 0.2 SOL entry fee
    /// Auto-starts when bracket is full
    pub fn register_tournament(ctx: Context<RegisterTournament>) -> Result<()> {
        let tournament = &mut ctx.accounts.tournament;

        require!(
            tournament.status == TournamentStatus::Registration,
            SolChessError::TournamentNotOpen
        );
        require!(
            tournament.registered_count < tournament.bracket_size,
            SolChessError::TournamentFull
        );

        // Check player isn't already registered
        let player_key = ctx.accounts.player.key();
        for i in 0..tournament.registered_count as usize {
            require!(
                tournament.players[i] != player_key,
                SolChessError::AlreadyRegistered
            );
        }

        // Add player to roster
        let idx = tournament.registered_count as usize;
        tournament.players[idx] = player_key;
        tournament.registered_count += 1;

        // Deposit entry fee into tournament vault
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.player.to_account_info(),
                    to: ctx.accounts.tournament_vault.to_account_info(),
                },
            ),
            tournament.entry_fee,
        )?;

        // Auto-start when bracket fills
        if tournament.registered_count == tournament.bracket_size {
            tournament.status = TournamentStatus::InProgress;
            tournament.current_round = 1;
            tournament.started_at = Clock::get()?.unix_timestamp;
            // Seed first round bracket with registered players
            for i in 0..tournament.registered_count as usize {
                tournament.bracket_winners[i] = tournament.players[i];
            }
        }

        emit!(TournamentPlayerRegistered {
            tournament_id: tournament.tournament_id,
            player: player_key,
            registered_count: tournament.registered_count,
            bracket_size: tournament.bracket_size,
        });

        Ok(())
    }

    /// Report a match result within a tournament round
    /// Called by the authority after each game concludes
    /// match_index: which match in the current round (0-based)
    /// winner: pubkey of the winning player
    pub fn advance_round(
        ctx: Context<AdvanceRound>,
        match_index: u8,
        winner: Pubkey,
    ) -> Result<()> {
        let tournament = &mut ctx.accounts.tournament;

        require!(
            tournament.status == TournamentStatus::InProgress,
            SolChessError::TournamentNotInProgress
        );

        let round = tournament.current_round;
        // Number of matches in this round = active_players / 2
        let active_players = tournament.bracket_size / (1u8.checked_shl((round - 1) as u32).unwrap_or(1));
        let matches_in_round = active_players / 2;

        require!(
            match_index < matches_in_round,
            SolChessError::InvalidMatchIndex
        );

        // Verify winner is one of the two players in this match
        let p1_idx = (match_index * 2) as usize;
        let p2_idx = p1_idx + 1;

        let p1 = tournament.bracket_winners[p1_idx];
        let p2 = tournament.bracket_winners[p2_idx];

        require!(
            winner == p1 || winner == p2,
            SolChessError::WinnerNotInMatch
        );

        // Write winner into their next-round slot
        let next_slot = match_index as usize;
        tournament.bracket_winners[next_slot] = winner;
        // Clear the losing slot to avoid stale data
        if next_slot != p2_idx {
            tournament.bracket_winners[p2_idx] = Pubkey::default();
        }

        // If all matches in this round are reported, advance
        let all_reported = (0..matches_in_round as usize)
            .all(|i| tournament.bracket_winners[i] != Pubkey::default());

        if all_reported {
            if matches_in_round == 1 {
                // Final match — we have a champion
                tournament.champion = winner;
                tournament.status = TournamentStatus::Completed;
                tournament.ended_at = Clock::get()?.unix_timestamp;

                emit!(TournamentCompleted {
                    tournament_id: tournament.tournament_id,
                    champion: winner,
                    prize: tournament.prize_lamports,
                });
            } else {
                // Advance to next round
                tournament.current_round += 1;

                emit!(TournamentRoundAdvanced {
                    tournament_id: tournament.tournament_id,
                    round: tournament.current_round,
                    remaining_players: matches_in_round,
                });
            }
        }

        emit!(TournamentMatchResult {
            tournament_id: tournament.tournament_id,
            round,
            match_index,
            winner,
        });

        Ok(())
    }

    /// Champion claims the tournament prize pool
    pub fn claim_tournament_prize(ctx: Context<ClaimTournamentPrize>) -> Result<()> {
        let tournament = &mut ctx.accounts.tournament;

        require!(
            tournament.status == TournamentStatus::Completed,
            SolChessError::TournamentNotCompleted
        );
        require!(
            ctx.accounts.champion.key() == tournament.champion,
            SolChessError::NotChampion
        );

        let prize = tournament.prize_lamports;

        // Prize to champion
        **ctx.accounts.tournament_vault.to_account_info().try_borrow_mut_lamports()? -= prize;
        **ctx.accounts.champion.to_account_info().try_borrow_mut_lamports()? += prize;

        // Remaining (platform fee) to treasury
        let remaining = ctx.accounts.tournament_vault.to_account_info().lamports();
        if remaining > 0 {
            **ctx.accounts.tournament_vault.to_account_info().try_borrow_mut_lamports()? -= remaining;
            **ctx.accounts.treasury.to_account_info().try_borrow_mut_lamports()? += remaining;
        }

        tournament.status = TournamentStatus::PrizeClaimed;

        emit!(TournamentPrizeClaimed {
            tournament_id: tournament.tournament_id,
            champion: tournament.champion,
            prize,
        });

        Ok(())
    }

    /// Cancel a tournament that hasn't started — enables refunds
    pub fn cancel_tournament(ctx: Context<CancelTournament>) -> Result<()> {
        let tournament = &mut ctx.accounts.tournament;

        require!(
            tournament.status == TournamentStatus::Registration,
            SolChessError::TournamentAlreadyStarted
        );
        require!(
            ctx.accounts.authority.key() == tournament.authority,
            SolChessError::NotTournamentAuthority
        );

        tournament.status = TournamentStatus::Cancelled;

        emit!(TournamentCancelled {
            tournament_id: tournament.tournament_id,
            registered_count: tournament.registered_count,
        });

        Ok(())
    }

    /// Refund a single player from a cancelled tournament
    pub fn refund_tournament_entry(ctx: Context<RefundTournamentEntry>) -> Result<()> {
        let tournament = &ctx.accounts.tournament;

        require!(
            tournament.status == TournamentStatus::Cancelled,
            SolChessError::TournamentNotCancelled
        );

        // Verify player was registered
        let player_key = ctx.accounts.player.key();
        let mut found = false;
        for i in 0..tournament.registered_count as usize {
            if tournament.players[i] == player_key {
                found = true;
                break;
            }
        }
        require!(found, SolChessError::NotRegistered);

        // Refund full entry fee
        let refund = tournament.entry_fee;
        **ctx.accounts.tournament_vault.to_account_info().try_borrow_mut_lamports()? -= refund;
        **ctx.accounts.player.to_account_info().try_borrow_mut_lamports()? += refund;

        emit!(TournamentRefund {
            tournament_id: tournament.tournament_id,
            player: player_key,
            amount: refund,
        });

        Ok(())
    }
}

// ============================================================
// 1v1 MATCH ACCOUNT STRUCTURES
// ============================================================

#[derive(Accounts)]
#[instruction(match_id: u64)]
pub struct CreateMatch<'info> {
    #[account(mut)]
    pub player: Signer<'info>,

    #[account(
        init,
        payer = player,
        space = 8 + MatchAccount::INIT_SPACE,
        seeds = [b"match", match_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub match_account: Account<'info, MatchAccount>,

    /// CHECK: PDA vault to hold wager funds
    #[account(
        mut,
        seeds = [b"vault", match_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub vault: SystemAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct JoinMatch<'info> {
    #[account(mut)]
    pub player: Signer<'info>,

    #[account(
        mut,
        seeds = [b"match", match_account.match_id.to_le_bytes().as_ref()],
        bump = match_account.bump,
    )]
    pub match_account: Account<'info, MatchAccount>,

    /// CHECK: PDA vault
    #[account(
        mut,
        seeds = [b"vault", match_account.match_id.to_le_bytes().as_ref()],
        bump = match_account.vault_bump,
    )]
    pub vault: SystemAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimVictory<'info> {
    #[account(mut)]
    pub claimer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"match", match_account.match_id.to_le_bytes().as_ref()],
        bump = match_account.bump,
    )]
    pub match_account: Account<'info, MatchAccount>,

    /// CHECK: PDA vault
    #[account(
        mut,
        seeds = [b"vault", match_account.match_id.to_le_bytes().as_ref()],
        bump = match_account.vault_bump,
    )]
    pub vault: SystemAccount<'info>,

    /// CHECK: Treasury account for platform fees
    #[account(mut)]
    pub treasury: AccountInfo<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct DeclareDraw<'info> {
    #[account(mut)]
    pub declarer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"match", match_account.match_id.to_le_bytes().as_ref()],
        bump = match_account.bump,
    )]
    pub match_account: Account<'info, MatchAccount>,

    /// CHECK: PDA vault
    #[account(
        mut,
        seeds = [b"vault", match_account.match_id.to_le_bytes().as_ref()],
        bump = match_account.vault_bump,
    )]
    pub vault: SystemAccount<'info>,

    /// CHECK: White player account for refund
    #[account(
        mut,
        constraint = player_white_account.key() == match_account.player_white
    )]
    pub player_white_account: AccountInfo<'info>,

    /// CHECK: Black player account for refund
    #[account(
        mut,
        constraint = player_black_account.key() == match_account.player_black
    )]
    pub player_black_account: AccountInfo<'info>,

    /// CHECK: Treasury for fees
    #[account(mut)]
    pub treasury: AccountInfo<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CancelMatch<'info> {
    #[account(mut)]
    pub player: Signer<'info>,

    #[account(
        mut,
        seeds = [b"match", match_account.match_id.to_le_bytes().as_ref()],
        bump = match_account.bump,
    )]
    pub match_account: Account<'info, MatchAccount>,

    /// CHECK: PDA vault
    #[account(
        mut,
        seeds = [b"vault", match_account.match_id.to_le_bytes().as_ref()],
        bump = match_account.vault_bump,
    )]
    pub vault: SystemAccount<'info>,

    pub system_program: Program<'info, System>,
}

// ============================================================
// TOURNAMENT ACCOUNT STRUCTURES
// ============================================================

#[derive(Accounts)]
#[instruction(tournament_id: u64)]
pub struct CreateTournament<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + TournamentAccount::INIT_SPACE,
        seeds = [b"tournament", tournament_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub tournament: Account<'info, TournamentAccount>,

    /// CHECK: PDA vault for tournament entry fees
    #[account(
        mut,
        seeds = [b"tournament_vault", tournament_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub tournament_vault: SystemAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RegisterTournament<'info> {
    #[account(mut)]
    pub player: Signer<'info>,

    #[account(
        mut,
        seeds = [b"tournament", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.bump,
    )]
    pub tournament: Account<'info, TournamentAccount>,

    /// CHECK: PDA vault
    #[account(
        mut,
        seeds = [b"tournament_vault", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.vault_bump,
    )]
    pub tournament_vault: SystemAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AdvanceRound<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"tournament", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.bump,
        constraint = tournament.authority == authority.key() @ SolChessError::NotTournamentAuthority,
    )]
    pub tournament: Account<'info, TournamentAccount>,
}

#[derive(Accounts)]
pub struct ClaimTournamentPrize<'info> {
    #[account(mut)]
    pub champion: Signer<'info>,

    #[account(
        mut,
        seeds = [b"tournament", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.bump,
    )]
    pub tournament: Account<'info, TournamentAccount>,

    /// CHECK: PDA vault
    #[account(
        mut,
        seeds = [b"tournament_vault", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.vault_bump,
    )]
    pub tournament_vault: SystemAccount<'info>,

    /// CHECK: Treasury for platform fees
    #[account(mut)]
    pub treasury: AccountInfo<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CancelTournament<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"tournament", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.bump,
    )]
    pub tournament: Account<'info, TournamentAccount>,

    /// CHECK: PDA vault
    #[account(
        mut,
        seeds = [b"tournament_vault", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.vault_bump,
    )]
    pub tournament_vault: SystemAccount<'info>,
}

#[derive(Accounts)]
pub struct RefundTournamentEntry<'info> {
    #[account(mut)]
    pub player: Signer<'info>,

    #[account(
        seeds = [b"tournament", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.bump,
    )]
    pub tournament: Account<'info, TournamentAccount>,

    /// CHECK: PDA vault
    #[account(
        mut,
        seeds = [b"tournament_vault", tournament.tournament_id.to_le_bytes().as_ref()],
        bump = tournament.vault_bump,
    )]
    pub tournament_vault: SystemAccount<'info>,
}

// ============================================================
// STATE
// ============================================================

#[account]
#[derive(InitSpace)]
pub struct MatchAccount {
    pub match_id: u64,
    pub player_white: Pubkey,
    pub player_black: Pubkey,
    pub wager_lamports: u64,
    pub time_control: u32,
    pub status: MatchStatus,
    pub winner: Pubkey,
    pub created_at: i64,
    pub started_at: i64,
    pub ended_at: i64,
    pub total_moves: u16,
    pub bump: u8,
    pub vault_bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct TournamentAccount {
    pub tournament_id: u64,
    pub authority: Pubkey,
    pub bracket_size: u8,
    pub entry_fee: u64,
    pub prize_lamports: u64,
    pub registered_count: u8,
    pub current_round: u8,
    pub total_rounds: u8,
    pub status: TournamentStatus,
    pub champion: Pubkey,
    pub created_at: i64,
    pub started_at: i64,
    pub ended_at: i64,
    #[max_len(32)]
    pub players: [Pubkey; MAX_PLAYERS],
    #[max_len(32)]
    pub bracket_winners: [Pubkey; MAX_PLAYERS],
    pub bump: u8,
    pub vault_bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, InitSpace)]
pub enum MatchStatus {
    WaitingForOpponent,
    InProgress,
    Completed,
    Draw,
    Cancelled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, InitSpace)]
pub enum TournamentStatus {
    Registration,
    InProgress,
    Completed,
    PrizeClaimed,
    Cancelled,
}

// ============================================================
// EVENTS
// ============================================================

#[event]
pub struct MatchCreated {
    pub match_id: u64,
    pub player_white: Pubkey,
    pub wager_lamports: u64,
    pub time_control: u32,
}

#[event]
pub struct MatchStarted {
    pub match_id: u64,
    pub player_white: Pubkey,
    pub player_black: Pubkey,
    pub total_pot: u64,
}

#[event]
pub struct MatchCompleted {
    pub match_id: u64,
    pub winner: Pubkey,
    pub payout: u64,
    pub total_moves: u16,
}

#[event]
pub struct MatchDraw {
    pub match_id: u64,
}

#[event]
pub struct MatchCancelled {
    pub match_id: u64,
}

#[event]
pub struct TournamentCreated {
    pub tournament_id: u64,
    pub bracket_size: u8,
    pub entry_fee: u64,
    pub prize: u64,
}

#[event]
pub struct TournamentPlayerRegistered {
    pub tournament_id: u64,
    pub player: Pubkey,
    pub registered_count: u8,
    pub bracket_size: u8,
}

#[event]
pub struct TournamentRoundAdvanced {
    pub tournament_id: u64,
    pub round: u8,
    pub remaining_players: u8,
}

#[event]
pub struct TournamentMatchResult {
    pub tournament_id: u64,
    pub round: u8,
    pub match_index: u8,
    pub winner: Pubkey,
}

#[event]
pub struct TournamentCompleted {
    pub tournament_id: u64,
    pub champion: Pubkey,
    pub prize: u64,
}

#[event]
pub struct TournamentPrizeClaimed {
    pub tournament_id: u64,
    pub champion: Pubkey,
    pub prize: u64,
}

#[event]
pub struct TournamentCancelled {
    pub tournament_id: u64,
    pub registered_count: u8,
}

#[event]
pub struct TournamentRefund {
    pub tournament_id: u64,
    pub player: Pubkey,
    pub amount: u64,
}

// ============================================================
// ERRORS
// ============================================================

#[error_code]
pub enum SolChessError {
    // Match errors
    #[msg("Wager must be at least 10,000 lamports")]
    WagerTooSmall,
    #[msg("Wager cannot exceed 10 SOL")]
    WagerTooLarge,
    #[msg("Time control must be between 60 and 3600 seconds")]
    InvalidTimeControl,
    #[msg("Match is not joinable")]
    MatchNotJoinable,
    #[msg("You cannot play against yourself")]
    CannotPlayYourself,
    #[msg("Match is not in progress")]
    MatchNotInProgress,
    #[msg("You are not a player in this match")]
    NotAPlayer,
    #[msg("Match has already started")]
    MatchAlreadyStarted,
    #[msg("Only the match creator can cancel")]
    NotMatchCreator,

    // Tournament errors
    #[msg("Bracket size must be 8, 16, or 32")]
    InvalidBracketSize,
    #[msg("Tournament is not open for registration")]
    TournamentNotOpen,
    #[msg("Tournament is full")]
    TournamentFull,
    #[msg("Player is already registered")]
    AlreadyRegistered,
    #[msg("Tournament is not in progress")]
    TournamentNotInProgress,
    #[msg("Invalid match index for this round")]
    InvalidMatchIndex,
    #[msg("Winner is not a participant in this match")]
    WinnerNotInMatch,
    #[msg("Tournament is not completed")]
    TournamentNotCompleted,
    #[msg("You are not the tournament champion")]
    NotChampion,
    #[msg("Not the tournament authority")]
    NotTournamentAuthority,
    #[msg("Tournament has already started")]
    TournamentAlreadyStarted,
    #[msg("Tournament is not cancelled")]
    TournamentNotCancelled,
    #[msg("Player is not registered in this tournament")]
    NotRegistered,
}
