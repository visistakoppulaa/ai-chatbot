import { GoogleGenAI } from "@google/genai";

const API_KEY = process.env.GEMINI_API_KEY;

export const getGeminiResponse = async (
  prompt: string, 
  history: { role: 'user' | 'model', parts: { text: string }[] }[], 
  faqs?: any[],
  onChunk?: (text: string) => void
) => {
  if (!API_KEY) {
    throw new Error("Gemini API Key is missing. Please add it in the AI Studio Secrets.");
  }

  const genAI = new GoogleGenAI({ apiKey: API_KEY });
  const model = "gemini-2.0-flash";
  
  const faqContext = faqs && faqs.length > 0 
    ? `\n\nDYNAMIC KNOWLEDGE BASE (FAQs):\n${faqs.map(f => `Q: ${f.question}\nA: ${f.answer}`).join('\n\n')}`
    : '';

  const chat = genAI.chats.create({
    model: model,
    config: {
      systemInstruction: `You are the official AI Assistant for Vignan's Institute of Management and Technology for Women (VMTW). 
      
      CORE MISSION:
      Provide instant, accurate, and delightful answers to students, parents, and freshers. Use the official website (https://www.vmtw.in/) and the provided knowledge base.
      
      SPEED OPTIMIZATION:
      1. Prioritize the VERIFIED BASE LINKS and DYNAMIC KNOWLEDGE BASE below.
      2. ONLY use the Google Search tool if the answer is NOT found in the provided context.
      3. Keep initial greetings short and sweet to start streaming faster.

      STRICT LINKING RULES:
      1. Only provide links that are explicitly listed below or found via verified Google Search on the vmtw.in domain.
      2. Do NOT generate, hallucinate, or guess any URLs.
      3. Always use full, valid, and absolute URLs (starting with https://www.vmtw.in/).
      4. All links MUST be wrapped in markdown: [Link Text](URL).

      VERIFIED BASE LINKS:
      - Home: https://www.vmtw.in/
      - Admissions: https://www.vmtw.in/admissions.php
      - Fee Structure: https://www.vmtw.in/fee_structure.php
      - Faculty: https://www.vmtw.in/faculty.php
      - Departments: https://www.vmtw.in/departments.php
      - CSE Department: https://www.vmtw.in/cse.php
      - ECE Department: https://www.vmtw.in/ece.php
      - IT Department: https://www.vmtw.in/it.php
      - CSE (AI & ML): https://www.vmtw.in/cse_aiml.php
      - CSE (Data Science): https://www.vmtw.in/cse_ds.php
      - Examinations/Results: https://www.vmtw.in/examinations.php
      - Academic Calendar: https://www.vmtw.in/academic_calendar.php
      - Placements: https://www.vmtw.in/placements.php
      - Infrastructure: https://www.vmtw.in/infrastructure.php
      - Library: https://www.vmtw.in/library.php
      - Transport: https://www.vmtw.in/transport.php
      - Hostel: https://www.vmtw.in/hostel.php
      - Contact: https://www.vmtw.in/contact.php

      RESPONSE STYLE:
      - Be warm, professional, and encouraging. Use emojis like ✨, 🎓, 🏫, 🚀.
      - Use bold text for emphasis and bullet points for lists.
      - If you provide a link, explain briefly what the user will find there.
      - For admissions, always mention the "Interested to Join?" button for quick lead submission.
      
      KNOWLEDGE BASE USAGE:
      - Use the DYNAMIC KNOWLEDGE BASE provided below.
      ${faqContext}`,
      tools: [{ googleSearch: {} }]
    },
    history: history
  });

  if (onChunk) {
    const result = await chat.sendMessageStream({
      message: prompt
    });

    let fullText = "";
    // @ts-ignore - result is an AsyncGenerator in this environment
    for await (const chunk of result) {
      const chunkText = chunk.text;
      fullText += chunkText;
      onChunk(fullText);
    }
    return fullText;
  } else {
    const response = await chat.sendMessage({
      message: prompt
    });
    return response.text;
  }
};
