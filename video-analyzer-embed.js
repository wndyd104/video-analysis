import { GoogleGenAI } from "@google/genai";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getElement(root, selector) {
  const element = root.querySelector(selector);
  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }
  return element;
}

function normalizeText(value, fallback = "") {
  return String(value ?? "").trim() || fallback;
}

export function attachVideoAnalyzer(options = {}) {
  const root = options.root || document;
  const config = options.config || window.APP_CONFIG || {};
  const apiKey = normalizeText(config.apiKey ?? options.apiKey);
  const model = normalizeText(config.model ?? options.model, "gemini-3.7-flash");
  const youtubePrompt = normalizeText(
    config.youtubePrompt ?? options.youtubePrompt,
    [
      "이 유튜브 영상의 내용을 아래 형식으로 한국어로 정리해줘.",
      "1. 핵심 요약 3줄",
      "2. 주요 장면 또는 타임라인",
      "3. 영상 분위기/톤",
      "4. 중요한 포인트",
      "5. 한 줄 평",
      "가능하면 시간 정보가 보이면 같이 써줘.",
    ].join("\n")
  );
  const filePrompt = normalizeText(
    config.filePrompt ?? options.filePrompt,
    [
      "이 영상의 핵심 내용을 아래 형식으로 한국어로 정리해줘.",
      "1. 핵심 요약 3줄",
      "2. 주요 장면",
      "3. 분위기/연출 특징",
      "4. 중요한 포인트",
      "5. 한 줄 평",
    ].join("\n")
  );
  const pollIntervalMs = Number(config.pollIntervalMs ?? options.pollIntervalMs ?? 4000);

  if (!apiKey) {
    throw new Error("API key is missing.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const youtubeUrlEl = getElement(root, options.youtubeUrlSelector || "#youtubeUrl");
  const videoFileEl = getElement(root, options.videoFileSelector || "#videoFile");
  const youtubeBtn = getElement(root, options.youtubeButtonSelector || "#btnYoutube");
  const fileBtn = getElement(root, options.fileButtonSelector || "#btnFile");
  const statusEl = getElement(root, options.statusSelector || "#status");
  const resultEl = getElement(root, options.resultSelector || "#result");

  const setStatus = (text) => {
    statusEl.textContent = text;
  };

  const setResult = (text) => {
    resultEl.textContent = text;
  };

  const formatResult = (text) => (text && text.trim() ? text.trim() : "결과가 비어 있습니다.");

  async function analyzeYoutube(url) {
    setStatus("⏳ 유튜브 영상을 분석하는 중입니다...");
    setResult("분석 결과를 준비 중입니다...");

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          fileData: {
            fileUri: url,
          },
        },
        {
          text: youtubePrompt,
        },
      ],
    });

    setStatus("✅ 분석 완료!");
    setResult(formatResult(response.text));
  }

  async function analyzeFile(file) {
    setStatus("⏳ 영상 파일을 업로드하고 처리 중입니다...");
    setResult("업로드 및 분석을 준비 중입니다...");

    const uploadedFile = await ai.files.upload({
      file,
      config: { mimeType: file.type || "video/mp4" },
    });

    let currentFile = await ai.files.get({ name: uploadedFile.name });
    while (currentFile.state === "PROCESSING") {
      setStatus("⏳ 영상 프레임 분석 처리 중... 잠시만 기다려주세요.");
      await sleep(pollIntervalMs);
      currentFile = await ai.files.get({ name: uploadedFile.name });
    }

    if (currentFile.state === "FAILED") {
      throw new Error("영상 처리에 실패했습니다.");
    }

    setStatus("⏳ AI가 분석 결과를 작성 중입니다...");

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          fileData: {
            fileUri: uploadedFile.uri,
            mimeType: uploadedFile.mimeType || file.type || "video/mp4",
          },
        },
        {
          text: filePrompt,
        },
      ],
    });

    setStatus("✅ 분석 완료!");
    setResult(formatResult(response.text));
  }

  youtubeBtn.addEventListener("click", async () => {
    const url = youtubeUrlEl.value.trim();
    if (!url) {
      alert("유튜브 URL을 입력하세요.");
      return;
    }

    try {
      await analyzeYoutube(url);
    } catch (error) {
      console.error(error);
      setStatus("❌ 오류 발생");
      setResult(error?.message || String(error));
    }
  });

  fileBtn.addEventListener("click", async () => {
    if (!videoFileEl.files.length) {
      alert("분석할 영상 파일을 선택하세요.");
      return;
    }

    try {
      await analyzeFile(videoFileEl.files[0]);
    } catch (error) {
      console.error(error);
      setStatus("❌ 오류 발생");
      setResult(error?.message || String(error));
    }
  });

  return {
    analyzeYoutube,
    analyzeFile,
    setStatus,
    setResult,
    destroy() {
      youtubeBtn.replaceWith(youtubeBtn.cloneNode(true));
      fileBtn.replaceWith(fileBtn.cloneNode(true));
    },
  };
}

window.VideoAnalyzerEmbed = { attachVideoAnalyzer };
