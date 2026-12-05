// A tiny server check. Later stages add the private calls to Azure and Gemini here,
// so the service keys stay on the server and never reach the phone.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    app: 'demixi',
    // These turn true once the keys are added in Vercel (stage 2).
    azureReady: Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION),
    geminiReady: Boolean(process.env.GEMINI_API_KEY),
  });
}
