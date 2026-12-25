import {NextResponse} from 'next/server'; import {z} from 'zod';
const Schema=z.object({items:z.array(z.object({code:z.string(),description:z.string(),unit:z.string(),quantity:z.number().nonnegative(),confidence:z.number().min(0).max(1),sourceType:z.literal('ai_assisted')}))});
export async function POST(req:Request){const body=await req.json().catch(()=>({}));
 // Gemini call integration point: send drawing/schedule, request structured JSON matching Schema. Never compute totals in LLM.
 const parsed=Schema.safeParse(body.items?body:{items:[]});
 if(!parsed.success)return NextResponse.json({error:parsed.error.flatten()},{status:400});
 return NextResponse.json({...parsed.data,warning:'AI-assisted extraction — QS human sign-off required before BOQ use.'});}
