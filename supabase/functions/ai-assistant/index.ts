// Supabase Edge Function: ai-assistant
// Proxies authorized CRM summary queries to Gemini API without exposing keys to the browser.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'GEMINI_API_KEY server muhitida sozlanmagan.',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 503 }
      );
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Autentifikatsiya talab qilinadi.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    const { question, snapshot } = await req.json();
    if (!question || typeof question !== 'string') {
      throw new Error('Savol matni majburiy.');
    }

    const systemInstruction =
      "Siz LUMOS o'quv markazi CRM tahlil yordamchisisiz. Faqat berilgan agregat statistikaga tayanib o'zbek lotin tilida qisqa va aniq javob bering. Taxmin qilmang.";

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${systemInstruction}\n\nJoriy ko'rsatkichlar (JSON):\n${JSON.stringify(snapshot || {})}\n\nSavol: ${question}`,
                },
              ],
            },
          ],
        }),
      }
    );

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message || 'Gemini API javob xatosi.');
    }

    const answer =
      payload?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Javob shakllantirib bo‘lmadi.';

    return new Response(
      JSON.stringify({ success: true, answer }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err?.message || 'AI xizmati xatosi' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    );
  }
});
