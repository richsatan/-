
import React from 'react';
import { ExamHistory } from '../types';

interface HistoryLogProps {
  history: ExamHistory[];
}

export const HistoryLog: React.FC<HistoryLogProps> = ({ history }) => {
  return (
    <div className="space-y-1">
      {history.length === 0 ? (
        <p className="text-[10px] text-zinc-700 font-bold uppercase text-center mt-10">尚无改卷数据</p>
      ) : (
        [...history].reverse().slice(0, 10).map((item) => (
          <div key={item.id} className="flex items-center justify-between py-2 border-b border-white/5 px-2">
            <span className="text-[10px] font-mono text-zinc-600">
              {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
            <div className="bg-zinc-800 px-3 py-1 rounded text-xs font-black text-blue-500 border border-white/5">
              SCORE: {item.userScore}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
