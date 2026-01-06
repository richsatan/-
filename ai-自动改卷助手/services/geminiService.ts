
import { GoogleGenAI, Type } from "@google/genai";

const GRADING_RUBRIC = `
你是一个极其死板、按点给分的阅卷机器。请扫描图片左上角红圈内的手写内容，按以下【逻辑门】严格执行：

### 第一步：寻找关键词组（术语）
- A组：音乐性 / 音韵节奏
- B组：镜头感 / 电影感 / 电影艺术
- C组：本质是文学 / 文学文本 / 无法完全转化

### 第二步：寻找契合点论述（分析）
- 对应A：印证了“互相转借”效果。
- 对应B：体现了对其他艺术的“吸收”或“转化”。
- 对应C：与材料一“不能完全转变成...”观点一致。

### 第三步：执行评分逻辑（严禁越权）
1. 【0分】：未提到任何关键词。
2. 【1分】：提到了关键词（A、B或C），但完全没有后续的契合点论述。
   *例：学生只写“鲁迅作品有音乐性和镜头感”，判定为只有术语，给1分。*
3. 【2分】：满足（关键词 + 对应契合点论述）的组合 1 套。
4. 【4分】：满足（关键词 + 对应契合点论述）的组合 2 套或以上。

### 注意事项：
- 严禁因为学生字多、态度认真而给高分。
- 严禁在没有看到“互相转借/吸收/转化/一致”等契合性词汇时给予2分或4分。
- 只要没有分析，全卷最高只能给1分。

只输出JSON，包含 score 字段。
`;

export const analyzeAnswer = async (base64Image: string): Promise<{ score: number | null, error?: string }> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          parts: [
            { text: GRADING_RUBRIC },
            {
              inlineData: {
                mimeType: "image/jpeg",
                data: base64Image.split(',')[1] || base64Image
              }
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { 
              type: Type.NUMBER, 
              description: "Strict score: 0, 1, 2, or 4 based on boolean logic." 
            }
          },
          required: ["score"]
        },
        temperature: 0.1
      }
    });

    const result = JSON.parse(response.text || '{"score": null}');
    return { score: result.score };
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    // Extract quota error if present
    if (error?.message?.includes('429') || error?.message?.includes('quota')) {
      return { score: null, error: 'QUOTA_EXHAUSTED' };
    }
    return { score: null, error: 'API_ERROR' };
  }
};
