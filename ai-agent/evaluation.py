"""Post-interview evaluation using LLM."""

import json
import httpx
from config import settings
from prompts.evaluation_prompt import build_evaluation_prompt


async def run_evaluation(
    session_id: str,
    transcript_entries: list[dict],
    scoring_criteria: dict,
):
    """Run post-interview evaluation and post results to backend."""

    prompt = build_evaluation_prompt(transcript_entries, scoring_criteria)

    # Use Google Gemini for evaluation (or Groq as fallback)
    if settings.LLM_PROVIDER == "gemini":
        import google.generativeai as genai
        genai.configure(api_key=settings.GOOGLE_API_KEY)
        model = genai.GenerativeModel("gemini-2.0-flash")
        response = await model.generate_content_async(prompt)
        result_text = response.text
    elif settings.LLM_PROVIDER == "groq":
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                json={
                    "model": "llama-3.3-70b-versatile",
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.3,
                },
                timeout=60,
            )
            resp.raise_for_status()
            result_text = resp.json()["choices"][0]["message"]["content"]
    else:
        print(f"Unknown LLM provider for evaluation: {settings.LLM_PROVIDER}")
        return

    # Parse JSON from response
    try:
        # Try to extract JSON from the response
        text = result_text.strip()
        if "```json" in text:
            text = text.split("```json")[1].split("```")[0]
        elif "```" in text:
            text = text.split("```")[1].split("```")[0]

        evaluation = json.loads(text)
    except (json.JSONDecodeError, IndexError) as e:
        print(f"Failed to parse evaluation JSON: {e}")
        print(f"Raw response: {result_text[:500]}")
        # Fallback evaluation
        evaluation = {
            "overallScore": 50,
            "technicalScore": 50,
            "communicationScore": 50,
            "confidenceScore": 50,
            "problemSolvingScore": 50,
            "summary": "Evaluation could not be fully processed. Please review the transcript.",
            "recommendation": "maybe",
        }

    # Post to backend
    payload = {
        "sessionId": session_id,
        "overallScore": evaluation.get("overallScore", 50),
        "technicalScore": evaluation.get("technicalScore", 50),
        "communicationScore": evaluation.get("communicationScore", 50),
        "confidenceScore": evaluation.get("confidenceScore", 50),
        "problemSolvingScore": evaluation.get("problemSolvingScore", 50),
        "scoresDetail": {
            "perQuestionFeedback": evaluation.get("perQuestionFeedback", []),
            "strengths": evaluation.get("strengths", []),
            "improvementTips": evaluation.get("improvementTips", []),
        },
        "summary": evaluation.get("summary", ""),
        "recommendation": evaluation.get("recommendation", "maybe"),
    }

    try:
        async with httpx.AsyncClient(
            base_url=settings.API_BASE_URL,
            timeout=30,
            headers={"X-Internal-Api-Key": settings.INTERNAL_API_KEY},
        ) as client:
            resp = await client.post("/api/v1/internal/evaluations", json=payload)
            resp.raise_for_status()
            print(f"Evaluation posted for session {session_id}: score={payload['overallScore']}")
    except Exception as e:
        print(f"Failed to post evaluation: {e}")
