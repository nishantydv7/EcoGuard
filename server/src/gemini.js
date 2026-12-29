import {GoogleGenAI} from '@google/genai';

export async function requestGemini(contents,responseJsonSchema,settings={}){
  const key=process.env.GEMINI_API_KEY?.trim();
  if(!key)throw Object.assign(new Error('Not configured'),{status:503});
  const ai=new GoogleGenAI({apiKey:key,vertexai:false,httpOptions:{timeout:25000,retryOptions:{attempts:1}}});
  const result=await ai.models.generateContent({
    model:process.env.GEMINI_MODEL?.trim()||'gemini-3.5-flash-lite',
    contents,
    config:{responseMimeType:'application/json',responseJsonSchema,...settings}
  });
  return result.text;
}
