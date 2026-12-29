// Supabase Edge Function: ai-assistant
// Proxies authorized CRM summary queries to Gemini API without exposing keys to the browser.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.112.2';
import { ClientError, getCorsHeaders, toSafeClientError } from '../_shared/security.ts';

const MAX_QUESTION_CHARS = 1500;
const MAX_SNAPSHOT_CHARS = 8000;

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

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
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Autentifikatsiya talab qilinadi.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'AI xizmati server muhiti to‘liq emas.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 503 }
      );
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(
        JSON.stringify({ success: false, error: 'Sessiya haqiqiy emas.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: profile } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (
      !profile ||
      profile.is_active === false ||
      !['super_admin', 'admin', 'manager', 'teacher'].includes(profile.role)
    ) {
      return new Response(
        JSON.stringify({ success: false, error: 'AI yordamchi faqat faol xodimlar uchun.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 403 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      throw new ClientError('So‘rov ma’lumoti noto‘g‘ri.', 400);
    }

    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) {
      throw new ClientError('Savol matni majburiy.', 400);
    }
    if (question.length > MAX_QUESTION_CHARS) {
      throw new ClientError(`Savol ${MAX_QUESTION_CHARS} ta belgidan oshmasligi kerak.`, 400);
    }

    const snapshotJson = JSON.stringify(body?.snapshot || {}).slice(0, MAX_SNAPSHOT_CHARS);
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
                  text: `${systemInstruction}\n\nJoriy ko'rsatkichlar (JSON):\n${snapshotJson}\n\nSavol: ${question}`,
                },
              ],
            },
          ],
        }),
      }
    );

    const payload = await response.json();
    if (!response.ok) {
      console.error('[ai-assistant Gemini error]', payload);
      throw new ClientError('AI xizmati hozir javob bera olmadi. Keyinroq urinib ko‘ring.', 502);
    }

    const answer =
      payload?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Javob shakllantirib bo‘lmadi.';

    return new Response(
      JSON.stringify({ success: true, answer }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (err: unknown) {
    const safe = toSafeClientError(err, 'AI xizmatida server xatosi yuz berdi.');
    return new Response(
      JSON.stringify({ success: false, error: safe.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: safe.status }
    );
  }
});
