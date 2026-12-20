export type GameType = "MINDI" | "BLACK_THREE";
export type GameVariant = "CUT_TRUMP" | "HIDE_TRUMP" | "STANDARD_250";
export type RoomStatus = "WAITING" | "IN_GAME" | "COMPLETED";
export type GamePhase =
  | "SELECTING_TRUMP"
  | "BIDDING"
  | "CALLING_PARTNER"
  | "PLAYING"
  | "COMPLETED";

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: string;
  avatarColor: string;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  expiresInMs: number;
  user: UserProfile;
}

export interface SeatView {
  seatIndex: number;
  userId: string | null;
  username: string;
  displayName: string;
  avatarColor: string;
  bot: boolean;
  connected: boolean;
}

export interface RoomSummary {
  code: string;
  gameType: GameType;
  variant: GameVariant;
  status: RoomStatus;
  hostDisplayName: string;
  playerCount: number;
  maxPlayers: number;
  humanCount: number;
  isPublic: boolean;
  createdAt: string;
}

export interface TrickCardView {
  seatIndex: number;
  cardCode: string;
}

export interface BlackThreeMeta {
  minBid: number;
  maxPoints: number;
  currentHighestBid: number;
  highestBidderSeat: number | null;
  bidHistory: Record<string, string>;
  minNextBid: number;
  requiredPartnerCount: number;
  calledPartnerCard: string | null;
  calledPartnerCards: string[];
  revealedPartnerSeat: number | null;
  revealedPartnerSeats: number[];
  capturedPoints: number[];
  teamsCombined: boolean;
  bidderTeamPoints: number;
  defenderTeamPoints: number;
}

export interface SeatResult {
  seatIndex: number;
  team: string;
  score: number;
  mindisWon: number;
  tricksWon: number;
  won: boolean;
  kot: boolean;
}

export interface GameResult {
  winningSide: string;
  summary: string;
  roundsPlayed: number;
  kot: boolean;
  seats: SeatResult[];
}

export interface PlayerGameView {
  gameType: GameType;
  variant: GameVariant;
  phase: GamePhase;
  playerCount: number;
  totalTricks: number;
  totalMindis: number;
  deckCount: number;
  removedCardsCount: number;
  removedCardsSummary: string;
  teamMode: boolean;
  viewerSeat: number;
  dealerSeat: number;
  currentTurnSeat: number;
  trickNumber: number;
  trumpSuit: string | null;
  trumpRevealed: boolean;
  leadSuit: string | null;
  turnDeadlineEpochMs: number | null;
  turnDurationSeconds: number | null;
  yourHand: string[];
  legalCards: string[];
  currentTrick: TrickCardView[];
  lastTrick: TrickCardView[];
  lastTrickWinnerSeat: number | null;
  handCounts: number[];
  tricksWon: number[];
  mindisWon: number[];
  capturedMindisBySeat: string[][];
  teamMindis: number[];
  teamTricks: number[];
  teamCapturedMindis: string[][];
  blackThree: BlackThreeMeta | null;
  eventLog: string[];
  result: GameResult | null;
}

export interface ChatMessage {
  id: string;
  senderUsername: string;
  senderDisplayName: string;
  senderColor: string;
  text: string;
  timestamp: string;
}

export interface VoiceSignal {
  type:
    | "VOICE_JOIN"
    | "VOICE_LEAVE"
    | "VOICE_MUTE"
    | "VOICE_STATE"
    | "OFFER"
    | "ANSWER"
    | "ICE_CANDIDATE";
  fromUsername: string;
  toUsername?: string;
  muted?: boolean;
  payload?: unknown;
}

export interface RoomStateResponse {
  code: string;
  gameType: GameType;
  variant: GameVariant;
  status: RoomStatus;
  hostUserId: string;
  isPublic: boolean;
  maxPlayers: number;
  yourSeat: number;
  seats: SeatView[];
  game: PlayerGameView | null;
  recentChat: ChatMessage[];
}

export interface GameActionRequest {
  type:
    | "SELECT_HIDE_TRUMP"
    | "PLACE_BID"
    | "PASS_BID"
    | "SELECT_TRUMP_AND_PARTNER"
    | "PLAY_CARD";
  cardCode?: string;
  suit?: string;
  bidAmount?: number;
  partnerCardCode?: string;
  partnerCardCodes?: string[];
}

export interface MatchParticipantView {
  seatIndex: number;
  displayName: string;
  bot: boolean;
  team: string;
  score: number;
  mindisWon: number;
  tricksWon: number;
  won: boolean;
}

export interface MatchHistoryItem {
  matchId: string;
  roomCode: string;
  gameType: GameType;
  variant: GameVariant;
  winningSide: string;
  summary: string;
  youWon: boolean;
  yourKot: boolean;
  yourScore: number;
  yourTricks: number;
  yourMindis: number;
  endedAt: string;
  participants: MatchParticipantView[];
}

export interface StatsView {
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  winRate: number;
  mindiPlayed: number;
  mindiWon: number;
  mindiKots: number;
  blackThreePlayed: number;
  blackThreeWon: number;
  totalPoints: number;
  currentStreak: number;
  bestStreak: number;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  displayName: string;
  avatarColor: string;
  gamesPlayed: number;
  gamesWon: number;
  mindiKots: number;
  totalPoints: number;
}
