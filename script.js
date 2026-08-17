import { GoogleGenAI } from "@google/genai";

const CONFIG = window.APP_CONFIG || {};
const API_KEY = String(CONFIG.apiKey || "").trim();
const MODEL_NAME = String(CONFIG.model || "gemini-3.7-flash").trim();
const YOUTUBE_PROMPT =
  String(CONFIG.youtubePrompt || "").trim() ||
  "이 유튜브 영상의 내용을 아래 형식으로 한국어로 정리해줘.\n1. 핵심 요약 3줄\n2. 주요 장면 또는 타임라인\n3. 영상의 분위기/톤\n4. 중요한 포인트\n5. 한 줄 평\n가능하면 시간 정보가 보이면 같이 써줘.";
const FILE_PROMPT =
  String(CONFIG.filePrompt || "").trim() ||
  "이 영상의 핵심 내용을 아래 형식으로 한국어로 정리해줘.\n1. 핵심 요약 3줄\n2. 주요 장면\n3. 분위기/연출 특징\n4. 중요한 포인트\n5. 한 줄 평";
const POLL_INTERVAL_MS = Number(CONFIG.pollIntervalMs || 4000);

const ai = new GoogleGenAI({ apiKey: API_KEY || "YOUR_API_KEY_HERE" });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRequiredElement(id) {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`필수 요소를 찾을 수 없습니다: #${id}`);
  }
  return element;
}

function setStatus(statusDiv, message) {
  statusDiv.textContent = message;
}

function setResult(resultDiv, message) {
  resultDiv.textContent = message;
}

function formatResult(text) {
  return text && text.trim() ? text.trim() : "결과가 비어 있습니다.";
}

function requireApiKey() {
  if (!API_KEY) {
    throw new Error("config.js의 apiKey가 비어 있습니다. 프로젝트 루트의 config.js에 값을 넣어주세요.");
  }
}

async function analyzeYoutubeVideo(url, statusDiv, resultDiv) {
  requireApiKey();
  setStatus(statusDiv, "⏳ 유튜브 영상을 분석하는 중입니다...");
  setResult(resultDiv, "분석 결과를 준비 중입니다...");

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [
      {
        fileData: {
          fileUri: url,
        },
      },
      {
        text: YOUTUBE_PROMPT,
      },
    ],
  });

  setStatus(statusDiv, "✅ 분석 완료!");
  setResult(resultDiv, formatResult(response.text));
}

async function analyzeUploadedVideo(file, statusDiv, resultDiv) {
  requireApiKey();
  setStatus(statusDiv, "⏳ 영상 파일을 업로드하고 처리 중입니다...");
  setResult(resultDiv, "업로드 및 분석을 준비 중입니다...");

  const uploadedFile = await ai.files.upload({
    file,
    config: { mimeType: file.type || "video/mp4" },
  });

  let currentFile = await ai.files.get({ name: uploadedFile.name });

  while (currentFile.state === "PROCESSING") {
    setStatus(statusDiv, "⏳ 영상 프레임 분석 처리 중... 잠시만 기다려주세요.");
    await sleep(POLL_INTERVAL_MS);
    currentFile = await ai.files.get({ name: uploadedFile.name });
  }

  if (currentFile.state === "FAILED") {
    throw new Error("영상 처리에 실패했습니다.");
  }

  setStatus(statusDiv, "⏳ AI가 분석 결과를 작성 중입니다...");

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [
      {
        fileData: {
          fileUri: uploadedFile.uri,
          mimeType: uploadedFile.mimeType || file.type || "video/mp4",
        },
      },
      {
        text: FILE_PROMPT,
      },
    ],
  });

  setStatus(statusDiv, "✅ 분석 완료!");
  setResult(resultDiv, formatResult(response.text));
}

document.addEventListener("DOMContentLoaded", () => {
  const statusDiv = getRequiredElement("status");
  const resultDiv = getRequiredElement("result");
  const youtubeBtn = getRequiredElement("btnYoutube");
  const fileBtn = getRequiredElement("btnFile");
  const youtubeUrlInput = getRequiredElement("youtubeUrl");
  const videoFileInput = getRequiredElement("videoFile");

  if (!API_KEY) {
    setStatus(statusDiv, "⚠️ config.js에 apiKey를 먼저 넣어주세요.");
  }

  youtubeBtn.addEventListener("click", async () => {
    const url = youtubeUrlInput.value.trim();
    if (!url) {
      alert("유튜브 URL을 입력하세요.");
      return;
    }

    try {
      await analyzeYoutubeVideo(url, statusDiv, resultDiv);
    } catch (error) {
      console.error(error);
      setStatus(statusDiv, "❌ 오류 발생");
      setResult(resultDiv, error?.message || String(error));
    }
  });

  fileBtn.addEventListener("click", async () => {
    if (!videoFileInput.files.length) {
      alert("분석할 영상 파일을 선택하세요.");
      return;
    }

    const file = videoFileInput.files[0];

    try {
      await analyzeUploadedVideo(file, statusDiv, resultDiv);
    } catch (error) {
      console.error(error);
      setStatus(statusDiv, "❌ 오류 발생");
      setResult(resultDiv, error?.message || String(error));
    }
  });
});
