
import React, { useState, useRef, useEffect } from 'react';
import { analyzeAnswer } from './services/geminiService';
import { ExamHistory, AppState } from './types';
import { HistoryLog } from './components/HistoryLog';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [history, setHistory] = useState<ExamHistory[]>([]);
  const [suggestedScore, setSuggestedScore] = useState<number | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isLocked, setIsLocked] = useState(false); 
  const [errorStatus, setErrorStatus] = useState<'NONE' | 'QUOTA' | 'ERROR'>('NONE');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // 自动循环扫描：增加间隔至 8 秒以节省配额，并增加错误重试机制
  useEffect(() => {
    let timer: number;
    
    const loop = async () => {
      // 如果配额用尽，增加等待时间
      const waitTime = errorStatus === 'QUOTA' ? 30000 : 8000;

      if (appState === AppState.STREAMING && suggestedScore === null && !isScanning && !isLocked) {
        await performAnalysis();
      }
      timer = window.setTimeout(loop, waitTime);
    };

    if (appState === AppState.STREAMING) {
      timer = window.setTimeout(loop, 2000); // 首次启动快一点
    }

    return () => clearTimeout(timer);
  }, [appState, suggestedScore, isScanning, isLocked, errorStatus]);

  const startCapture = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" } as any,
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setAppState(AppState.STREAMING);
      setErrorStatus('NONE');
      stream.getVideoTracks()[0].onended = stopCapture;
    } catch (err) {
      alert("请开启屏幕录制权限");
    }
  };

  const stopCapture = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    setAppState(AppState.IDLE);
    setSuggestedScore(null);
    setIsLocked(false);
    setErrorStatus('NONE');
  };

  const performAnalysis = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    setIsScanning(true);
    const canvas = canvasRef.current;
    const video = videoRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const base64Image = canvas.toDataURL('image/jpeg', 0.5); // 降低质量以减小 payload
      
      try {
        const result = await analyzeAnswer(base64Image);
        if (result.error === 'QUOTA_EXHAUSTED') {
          setErrorStatus('QUOTA');
          return;
        } else if (result.error) {
          setErrorStatus('ERROR');
          return;
        }

        setErrorStatus('NONE');
        if (result.score !== null) {
          setSuggestedScore(result.score);
          setIsLocked(true); 
        }
      } catch (e) {
        console.error(e);
        setErrorStatus('ERROR');
      } finally {
        setIsScanning(false);
      }
    }
  };

  const handleConfirmScore = (score: number) => {
    const record: ExamHistory = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      image: '',
      result: { score, reasoning: '', points: [], feedback: '' },
      userScore: score
    };
    setHistory(prev => [...prev, record]);

    setSuggestedScore(null);
    setIsLocked(false);
    setErrorStatus('NONE');
  };

  return (
    <div className="h-screen bg-zinc-950 flex flex-col text-white overflow-hidden">
      {/* 顶部精简导航 */}
      <div className="p-3 bg-zinc-900 border-b border-white/10 flex justify-between items-center shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex flex-col">
            <h1 className="text-sm font-black tracking-tighter text-blue-500 italic">PRECISION-GRADER v3.1</h1>
            <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest">死板逻辑 · 配额优化</span>
          </div>
          <div className={`px-3 py-1 rounded-full border text-[10px] font-black transition-colors ${
            errorStatus === 'QUOTA' ? 'bg-red-500/20 border-red-500 text-red-400' :
            isLocked ? 'bg-blue-500/20 border-blue-500 text-blue-400' : 
            'bg-black/40 border-white/5 text-zinc-500'
          }`}>
            {errorStatus === 'QUOTA' ? '配额用尽(429)，30秒后重试' : (isLocked ? '已锁定当前分值' : (isScanning ? '分析中...' : '等待下一题'))}
          </div>
        </div>
        
        <div className="flex gap-2">
          {appState === AppState.IDLE ? (
            <button onClick={startCapture} className="bg-blue-600 hover:bg-blue-500 px-6 py-2 rounded-lg font-black text-xs transition-all">
              连接阅卷窗口
            </button>
          ) : (
            <button onClick={stopCapture} className="bg-zinc-800 hover:bg-red-600 px-4 py-2 rounded-lg font-black text-xs transition-all">
              断开
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* 直播区域 */}
        <div className="flex-[2] relative bg-black flex items-center justify-center border-r border-white/5 overflow-hidden">
          <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-contain ${isLocked ? 'opacity-40 grayscale-[0.5]' : 'opacity-100'} transition-all duration-300`} />
          <canvas ref={canvasRef} className="hidden" />
          
          {errorStatus === 'QUOTA' && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center p-10 text-center">
              <i className="fas fa-clock text-4xl text-amber-500 mb-4"></i>
              <h3 className="text-lg font-black mb-2 uppercase">请求过于频繁</h3>
              <p className="text-zinc-400 text-sm max-w-sm">您正在使用免费额度，Gemini API 限制了请求频率。系统已自动进入冷却模式，30秒后将自动恢复扫描。</p>
            </div>
          )}

          {isLocked && (
            <div className="absolute top-10 bg-blue-600 px-4 py-2 rounded-full shadow-2xl animate-bounce">
              <span className="text-xs font-black">检测到分数！请在右侧确认 ➔</span>
            </div>
          )}
        </div>

        {/* 控制面板 */}
        <div className="w-[380px] bg-zinc-900 flex flex-col shrink-0">
          <div className="flex-1 flex flex-col items-center justify-center p-6 relative">
            {suggestedScore !== null ? (
              <div className="flex flex-col items-center animate-in zoom-in duration-200">
                <span className="text-[10px] font-black text-zinc-600 uppercase mb-2">AI 严审建议</span>
                <div className="text-[220px] leading-none font-black text-white drop-shadow-[0_0_40px_rgba(59,130,246,0.5)]">
                  {suggestedScore}
                </div>
                <button 
                  onClick={() => { setIsLocked(false); performAnalysis(); }} 
                  className="mt-4 text-[10px] text-zinc-500 hover:text-white underline font-bold transition-colors"
                >
                  分值不对？重新分析
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div className={`w-16 h-16 border-t-2 ${errorStatus === 'QUOTA' ? 'border-amber-500' : 'border-blue-500'} rounded-full animate-spin`}></div>
                <p className="mt-6 text-[11px] font-black text-zinc-600 uppercase tracking-[0.2em]">
                  {errorStatus === 'QUOTA' ? '等待冷却时间结束...' : '正在自动捕捉画面...'}
                </p>
                {appState === AppState.STREAMING && (
                  <button 
                    onClick={performAnalysis} 
                    disabled={isScanning || errorStatus === 'QUOTA'}
                    className="mt-10 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed px-4 py-2 rounded text-[10px] font-black uppercase tracking-widest border border-white/5"
                  >
                    手动触发扫描
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 评分键位 */}
          <div className="p-6 bg-black/40 border-t border-white/5">
            <div className="grid grid-cols-5 gap-2 mb-4">
              {[0, 1, 2, 3, 4].map(score => (
                <button
                  key={score}
                  onClick={() => handleConfirmScore(score)}
                  className={`h-20 rounded-xl flex items-center justify-center text-3xl font-black transition-all transform active:scale-95 ${
                    suggestedScore === score 
                    ? 'bg-blue-600 text-white shadow-[0_0_30px_rgba(59,130,246,0.6)] scale-110 z-10' 
                    : 'bg-zinc-800 text-zinc-600 hover:bg-zinc-700 hover:text-white'
                  }`}
                >
                  {score}
                </button>
              ))}
            </div>
            <p className="text-center text-[10px] font-black text-zinc-500 uppercase tracking-tighter">确认分数并同步 ➔ 画面锁解开</p>
          </div>

          {/* 历史记录 */}
          <div className="h-44 overflow-y-auto bg-zinc-950 p-4 border-t border-white/5">
             <HistoryLog history={history} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
