// A tiny server check, shown at the bottom of Demixi's home screen.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json({
    ok: true,
    app: 'demixi',
    // Turns true once GEMINI_API_KEY is added in Vercel.
    geminiReady: Boolean(process.env.GEMINI_API_KEY),
  })
}
