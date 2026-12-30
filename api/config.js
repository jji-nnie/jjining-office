// Vercel Serverless Function : 브라우저에 공개 가능한 Supabase 접속 정보(URL + Anon Key)만 안전하게 전달
// Service Role Key나 AI API Key는 절대 이 파일에서 반환하지 않습니다.
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  res.status(200).json({ supabaseUrl, supabaseAnonKey });
};
