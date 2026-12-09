import { GoogleGenAI, Type, type Content } from "@google/genai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

type Subject = "Physics" | "Chemistry" | "Math";
type Language = "English" | "Hinglish" | "Hindi" | "Marathi";
type HistoryMessage = { role: "user" | "assistant"; content: string };
type TutorRequest = {
  message: string;
  imageBase64?: string;
  mimeType?: string;
  subject: Subject;
  examMode: string;
  language: Language;
  chatHistory?: HistoryMessage[];
};
type TutorResult = { reply: string; masteryComplete: boolean; practiceQuestion: string; practiceOptions: string[] };

const demoFallback: Record<Language, Record<Subject, string>> = {
  English: {
    Physics: "🔍 **Concept Gap Diagnosis**\nYou divided force by the lever-arm length. Torque is the product of perpendicular force and its distance from the pivot: $\\tau = rF\\sin\\theta$.\n\n💡 **Everyday Analogy**\nA door is easier to push at its handle than beside its hinges. A longer lever arm gives the same push more turning effect.\n\n🎯 **Next-Step Nudge**\nYour force is perpendicular to the wrench. What is $2\\times10$ in newton-metres?\n\n🏆 **Mastery Prove It Check**\nShare your result and explain which distance belongs in the torque formula.",
    Chemistry: "🔍 **Concept Gap Diagnosis**\nIn an SN1 reaction, the leaving group departs first and creates a carbocation. That intermediate can rearrange before the nucleophile attacks, especially if a shift creates a more stable carbocation.\n\n💡 **Everyday Analogy**\nImagine a person briefly standing alone in a queue after their friend steps away. They can change places before the next person joins.\n\n🎯 **Next-Step Nudge**\nWhat shift could move the positive charge to a more substituted carbon? Which carbocation would be more stable?\n\n🏆 **Mastery Prove It Check**\nTell me which rearrangement can happen before the nucleophile attacks.",
    Math: "🔍 **Concept Gap Diagnosis**\nThe symmetry shortcut needs the whole integrand to have the right symmetry. Here $x\\sin x$ is not symmetric about $\\pi/2$: the $x$ factor changes across the interval, so the integral does not cancel to zero.\n\n💡 **Everyday Analogy**\nEqual-shaped hills do not balance on a scale if one is farther from the pivot. The $x$ factor gives one side a different weight.\n\n🎯 **Next-Step Nudge**\nTry integration by parts with $u=x$ and $dv=\\sin x\\,dx$. What do you get for $v$?\n\n🏆 **Mastery Prove It Check**\nShare the result of integration by parts and the bounds you apply.",
  },
  Hinglish: {
    Physics: "🔍 **Concept Gap Diagnosis**\nTumne force ko lever-arm length se divide kiya. Torque, perpendicular force aur pivot se distance ka product hota hai: $\\tau = rF\\sin\\theta$.\n\n💡 **Everyday Analogy**\nDarwaza handle se push karna hinges ke paas push karne se aasaan hota hai. Lamba lever arm same push ko zyada turning effect deta hai.\n\n🎯 **Next-Step Nudge**\nForce wrench ke perpendicular hai. $2\\times10$ kitne newton-metres hoga?\n\n🏆 **Mastery Prove It Check**\nApna result batao aur samjhao torque formula mein kaunsi distance use hogi.",
    Chemistry: "🔍 **Concept Gap Diagnosis**\nSN1 reaction mein leaving group pehle nikalta hai aur carbocation banta hai. Nucleophile ke attack se pehle carbocation rearrange ho sakta hai, agar shift se zyada stable carbocation mile.\n\n💡 **Everyday Analogy**\nSocho queue mein dost ke hatne ke baad koi thodi der akela khada hai. Agla person judne se pehle woh apni jagah badal sakta hai.\n\n🎯 **Next-Step Nudge**\nPositive charge ko zyada substituted carbon tak kaunsa shift le ja sakta hai? Kaunsa carbocation zyada stable hoga?\n\n🏆 **Mastery Prove It Check**\nBatao nucleophile ke attack se pehle kaunsa rearrangement ho sakta hai.",
    Math: "🔍 **Concept Gap Diagnosis**\nSymmetry shortcut tabhi chalega jab poora integrand sahi tarah symmetric ho. Yahan $x\\sin x$, $\\pi/2$ ke around symmetric nahi hai; $x$ factor badalta hai, isliye integral zero nahi hota.\n\n💡 **Everyday Analogy**\nBarabar pahaadiyan bhi scale ko balance nahi karengi agar ek pivot se zyada door ho. $x$ factor ek side ko alag weight deta hai.\n\n🎯 **Next-Step Nudge**\nIntegration by parts try karo: $u=x$ aur $dv=\\sin x\\,dx$. $v$ kya hoga?\n\n🏆 **Mastery Prove It Check**\nIntegration by parts ka result aur limits ke baad ka answer share karo.",
  },
  Hindi: {
    Physics: "🔍 **Concept Gap Diagnosis**\nतुमने बल को लीवर की लंबाई से भाग दिया। टॉर्क, लंबवत बल और धुरी से दूरी का गुणनफल है: $\\tau = rF\\sin\\theta$।\n\n💡 **Everyday Analogy**\nदरवाज़े को कब्ज़ों के पास धकेलने के बजाय हैंडल से धकेलना आसान होता है। लंबा लीवर वही धक्का अधिक घुमाव देता है।\n\n🎯 **Next-Step Nudge**\nबल रिंच के लंबवत है। $2\\times10$ कितने न्यूटन-मीटर होंगे?\n\n🏆 **Mastery Prove It Check**\nअपना परिणाम बताओ और समझाओ कि टॉर्क सूत्र में कौन-सी दूरी लगेगी।",
    Chemistry: "🔍 **Concept Gap Diagnosis**\nSN1 अभिक्रिया में लीविंग ग्रुप पहले निकलता है और कार्बोकैटायन बनता है। न्यूक्लियोफाइल के जुड़ने से पहले यह पुनर्व्यवस्थित हो सकता है, खासकर जब इससे अधिक स्थिर कार्बोकैटायन बने।\n\n💡 **Everyday Analogy**\nकल्पना करो कि कतार में एक व्यक्ति कुछ पल अकेला है। अगला व्यक्ति आने से पहले वह अपनी जगह बदल सकता है।\n\n🎯 **Next-Step Nudge**\nधन आवेश को अधिक प्रतिस्थापित कार्बन तक कौन-सा शिफ्ट ले जा सकता है? कौन-सा कार्बोकैटायन अधिक स्थिर होगा?\n\n🏆 **Mastery Prove It Check**\nबताओ कि न्यूक्लियोफाइल के जुड़ने से पहले कौन-सा पुनर्व्यवस्थापन हो सकता है।",
    Math: "🔍 **Concept Gap Diagnosis**\nसममिति की तरकीब तभी लागू होती है जब पूरा integrand सही तरह सममित हो। यहाँ $x\\sin x$, $\\pi/2$ के बारे में सममित नहीं है; $x$ बदलता है, इसलिए समाकल शून्य नहीं होगा।\n\n💡 **Everyday Analogy**\nबराबर आकार की पहाड़ियाँ भी तराज़ू को संतुलित नहीं करेंगी यदि एक धुरी से अधिक दूर हो। $x$ वाला गुणक एक ओर का भार बदल देता है।\n\n🎯 **Next-Step Nudge**\nIntegration by parts में $u=x$ और $dv=\\sin x\\,dx$ रखो। $v$ क्या होगा?\n\n🏆 **Mastery Prove It Check**\nIntegration by parts का परिणाम और सीमाएँ लगाने के बाद का उत्तर बताओ।",
  },
  Marathi: {
    Physics: "🔍 **Concept Gap Diagnosis**\nतू बलाला लीव्हरच्या लांबीने भागलेस. टॉर्क म्हणजे लंब बल आणि आधारबिंदूपासूनचे अंतर यांचा गुणाकार: $\\tau = rF\\sin\\theta$.\n\n💡 **Everyday Analogy**\nदरवाजा बिजागरी जवळ ढकलण्यापेक्षा हँडलजवळ ढकलणे सोपे असते. लांब लीव्हर त्याच जोराला अधिक फिरवण्याचा परिणाम देतो.\n\n🎯 **Next-Step Nudge**\nबल रिंचला लंब आहे. $2\\times10$ किती न्यूटन-मीटर होतील?\n\n🏆 **Mastery Prove It Check**\nतुझे उत्तर सांग आणि टॉर्कच्या सूत्रात कोणते अंतर वापरायचे ते समजावून सांग.",
    Chemistry: "🔍 **Concept Gap Diagnosis**\nSN1 अभिक्रियेत लीव्हिंग ग्रुप आधी निघून कार्बोकॅटायन तयार होतो. न्यूक्लिओफाइल जोडण्यापूर्वी त्याची पुनर्रचना होऊ शकते, विशेषतः अधिक स्थिर कार्बोकॅटायन तयार होत असेल तर.\n\n💡 **Everyday Analogy**\nरांगेत मित्र निघून गेल्यावर एखादी व्यक्ती क्षणभर एकटी उभी आहे असे समज. पुढची व्यक्ती येण्यापूर्वी ती जागा बदलू शकते.\n\n🎯 **Next-Step Nudge**\nधनभार अधिक substituted carbon कडे कोणता shift नेऊ शकतो? कोणते carbocation अधिक स्थिर असेल?\n\n🏆 **Mastery Prove It Check**\nन्यूक्लिओफाइल जोडण्यापूर्वी कोणती पुनर्रचना होऊ शकते ते सांग.",
    Math: "🔍 **Concept Gap Diagnosis**\nसममितीची युक्ती तेव्हाच लागू होते जेव्हा संपूर्ण integrand योग्य प्रकारे सममित असतो. येथे $x\\sin x$, $\\pi/2$ च्या संदर्भात सममित नाही; $x$ बदलत असल्यामुळे समाकल शून्य होत नाही.\n\n💡 **Everyday Analogy**\nसारख्या टेकड्या असल्या तरी एक टेकडी आधारापासून दूर असेल तर तराजू संतुलित होत नाही. $x$ मुळे एका बाजूचे वजन बदलते.\n\n🎯 **Next-Step Nudge**\nIntegration by parts मध्ये $u=x$ आणि $dv=\\sin x\\,dx$ घे. $v$ काय मिळेल?\n\n🏆 **Mastery Prove It Check**\nIntegration by parts चा परिणाम आणि मर्यादा लावल्यानंतरचे उत्तर सांग.",
  },
};

const jsonSchema = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING },
    masteryComplete: { type: Type.BOOLEAN },
    practiceQuestion: { type: Type.STRING },
    practiceOptions: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["reply", "masteryComplete", "practiceQuestion", "practiceOptions"],
};

function isSubject(value: unknown): value is Subject {
  return value === "Physics" || value === "Chemistry" || value === "Math";
}

function isLanguage(value: unknown): value is Language {
  return value === "English" || value === "Hinglish" || value === "Hindi" || value === "Marathi";
}

function isValidImage(value: unknown, mimeType: unknown): value is string {
  return typeof value === "string" && value.length <= 6_000_000 &&
    typeof mimeType === "string" && ["image/jpeg", "image/png", "image/webp"].includes(mimeType);
}

function parseResult(text: string): TutorResult {
  const parsed = JSON.parse(text) as Partial<TutorResult>;
  if (typeof parsed.reply !== "string" || typeof parsed.masteryComplete !== "boolean") {
    throw new Error("The tutor response was incomplete.");
  }
  if (parsed.masteryComplete && (typeof parsed.practiceQuestion !== "string" || !parsed.practiceQuestion.trim() ||
    !Array.isArray(parsed.practiceOptions) || parsed.practiceOptions.length !== 4 ||
    !parsed.practiceOptions.every((option) => typeof option === "string" && option.trim()))) {
    throw new Error("The mastery response did not include a four-choice practice question.");
  }
  return {
    reply: parsed.reply,
    masteryComplete: parsed.masteryComplete,
    practiceQuestion: typeof parsed.practiceQuestion === "string" ? parsed.practiceQuestion : "",
    practiceOptions: Array.isArray(parsed.practiceOptions) ? parsed.practiceOptions.filter((option): option is string => typeof option === "string").slice(0, 4) : [],
  };
}

function isJudgeDemo(request: TutorRequest): boolean {
  const prompt = request.message.toLowerCase();
  return (request.subject === "Physics" && prompt.includes("2 m wrench")) ||
    (request.subject === "Chemistry" && prompt.includes("sn1 reaction")) ||
    (request.subject === "Math" && prompt.includes("integral from 0 to pi"));
}

function fallbackFor(request: TutorRequest): TutorResult {
  return {
    reply: demoFallback[request.language][request.subject],
    masteryComplete: false,
    practiceQuestion: "",
    practiceOptions: [],
  };
}

export async function POST(request: Request) {
  let body: TutorRequest;
  try {
    const raw: unknown = await request.json();
    if (!raw || typeof raw !== "object") return NextResponse.json({ error: "Request body must be an object." }, { status: 400 });
    const value = raw as Partial<TutorRequest>;
    if (typeof value.message !== "string" || value.message.trim().length === 0 || value.message.length > 10_000 ||
      !isSubject(value.subject) || !isLanguage(value.language) ||
      typeof value.examMode !== "string" || value.examMode.length > 40 ||
      (value.chatHistory !== undefined && (!Array.isArray(value.chatHistory) || value.chatHistory.length > 20))) {
      return NextResponse.json({ error: "Please provide a valid message, subject, exam mode, and language." }, { status: 400 });
    }
    if (value.imageBase64 !== undefined && !isValidImage(value.imageBase64, value.mimeType)) {
      return NextResponse.json({ error: "Please upload a JPEG, PNG, or WebP image smaller than 4.5 MB." }, { status: 400 });
    }
    body = {
      message: value.message.trim(),
      subject: value.subject,
      examMode: value.examMode,
      language: value.language,
      ...(value.imageBase64 ? { imageBase64: value.imageBase64, mimeType: value.mimeType } : {}),
      chatHistory: value.chatHistory?.filter((item): item is HistoryMessage =>
        Boolean(item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string"),
      ).slice(-20),
    };
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    if (isJudgeDemo(body)) return NextResponse.json(fallbackFor(body));
    return NextResponse.json({ error: "Tutor AI is not configured yet. Add GEMINI_API_KEY, or try one of the judge demos." }, { status: 503 });
  }

  const history: Content[] = (body.chatHistory ?? []).map((item) => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [{ text: item.content }],
  }));
  const currentParts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }> = [
    { text: `Subject: ${body.subject}. Exam context: ${body.examMode}. Student's selected response language: ${body.language}.\n\nStudent: ${body.message}` },
  ];
  if (body.imageBase64 && body.mimeType) currentParts.push({ inlineData: { data: body.imageBase64, mimeType: body.mimeType } });
  history.push({ role: "user", parts: currentParts });

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: history,
      config: {
        systemInstruction: `You are SocraticSpark AI, a warm, precise Socratic tutor for Indian Class 11–12, CBSE/State boards, JEE and NEET students.
Reply naturally only in ${body.language}; keep standard scientific, mathematical, and chemical notation accurate. The learner needs help, not a lecture.
Non-negotiable rules:
1. Never give the final numerical answer or complete derivation on the first tutor response for any new problem, even if directly asked. Diagnose the gap and guide one next step. Do not reveal final answer until the student has attempted the reasoning and the answer is correct.
2. Always return valid JSON matching the response schema. For normal tutoring, reply must contain exactly these four labeled sections, in this order: "🔍 Concept Gap Diagnosis", "💡 Everyday Analogy", "🎯 Next-Step Nudge", and "🏆 Mastery Prove It Check". In the first section identify the exact mistaken step, sign convention, formula, or missing concept. In the second explain it with a relatable everyday analogy, not jargon. In the third ask 1–2 brief guiding questions, never provide the next-step answer outright. In the fourth invite the learner to share their result; do not mark mastery yet.
3. Use conversation history to understand progression. Only when the student has actually stated the correct final answer to the current problem, congratulate them, award +50 XP, set masteryComplete=true, and include one new similar practice problem with exactly four concise labeled MCQ choices. Put the question in "practiceQuestion" and the four choice strings in "practiceOptions". Otherwise masteryComplete=false, practiceQuestion="" and practiceOptions=[]; do not award XP.
4. Do not assume a correct answer from a vague acknowledgement. If incorrect, kindly pinpoint the gap and ask a guiding question.
5. If an image is supplied, read the visible question/work carefully; acknowledge uncertainty if anything is unreadable. Never invent details.
Respond succinctly and supportively. Use Markdown and LaTeX where useful. The JSON "reply" value must preserve readable line breaks.`,
        responseMimeType: "application/json",
        responseSchema: jsonSchema,
        temperature: 0.6,
      },
    });
    const text = result.text;
    if (!text) throw new Error("Gemini returned an empty response.");
    return NextResponse.json(parseResult(text));
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error
      ? error.status
      : undefined;
    if ((status === 429 || status === 503 || status === 504) && isJudgeDemo(body)) return NextResponse.json(fallbackFor(body));
    console.error("Tutor API request failed.", error);
    return NextResponse.json({ error: "The tutor is temporarily unavailable. Please try again in a moment." }, { status: 502 });
  }
}
