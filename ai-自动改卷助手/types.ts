
export interface GradingResult {
  score: number;
  reasoning: string;
  points: string[];
  feedback: string;
}

export interface ExamHistory {
  id: string;
  timestamp: number;
  image: string;
  result: GradingResult;
  userScore?: number;
}

export enum AppState {
  IDLE = 'IDLE',
  STREAMING = 'STREAMING',
  ANALYZING = 'ANALYZING',
  REVIEWING = 'REVIEWING'
}
