"""Post-interview evaluation using LLM."""

import json
import httpx
from config import settings
from plugins.factory import DEFAULT_MODELS
from prompts.evaluation_prompt import build_evaluation_prompt


async def run_evaluation(
    session_id: str,
    transcript_entries: list[dict],
    scoring_criteria: dict,
):
    """Run post-interview evaluation and post results to backend."""

    prompt = build_evaluation_prompt(transcript_entries, scoring_criteria)

    # Model names come from the same place as the conversational LLM, so a
    # retirement is fixed once. This path used to pin its own copies of
    # gemini-2.0-flash and llama-3.3-70b-versatile; both were retired, and the
    # 404 propagated out of run_evaluation as an unhandled exception. The
    # candidate was then left on "Analyzing your interview..." forever, because
    # the results page polls for a row that was never written.
    provider = settings.LLM_PROVIDER.lower()
    model = settings.LLM_MODEL or DEFAULT_MODELS.get(provider)

    # Never raise out of here. An empty result_text falls through to the
    # fallback evaluation below, which still gets posted, so the candidate sees
    # a finished page instead of a spinner that never resolves.
    result_text = ""
    try:
        if provider == "gemini":
            import google.generativeai as genai
            genai.configure(api_key=settings.GOOGLE_API_KEY)
            gemini_model = genai.GenerativeModel(model)
            response = await gemini_model.generate_content_async(prompt)
            result_text = response.text
        elif provider == "groq":
            async with httpx.AsyncClient() as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                    json={
                        "model": model,
                        "messages": [{"role": "user", "content": prompt}],
                        "temperature": 0.3,
                    },
                    timeout=60,
                )
                resp.raise_for_status()
                result_text = resp.json()["choices"][0]["message"]["content"]
        else:
            print(f"Unknown LLM provider for evaluation: {provider}")
    except Exception as e:
        print(f"Evaluation LLM call failed (provider={provider}, model={model}): {e}")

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
