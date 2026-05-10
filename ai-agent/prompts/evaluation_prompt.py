EVALUATION_PROMPT = """You are an expert interview evaluator with years of experience assessing candidates. Analyze the following interview transcript carefully.

INTERVIEW TRANSCRIPT:
{transcript}

SCORING CRITERIA:
{criteria}

Evaluate the candidate and respond with ONLY valid JSON in this exact format:
{{
  "overallScore": <0-100>,
  "technicalScore": <0-100>,
  "communicationScore": <0-100>,
  "confidenceScore": <0-100>,
  "problemSolvingScore": <0-100>,
  "summary": "<2-3 paragraph summary covering performance, notable moments, and overall impression>",
  "recommendation": "<one of: strong_yes, yes, maybe, no, strong_no>",
  "strengths": [
    "<specific strength observed, with example from transcript>",
    "<another strength>"
  ],
  "improvementTips": [
    "<actionable tip the candidate can work on>",
    "<another tip>"
  ],
  "perQuestionFeedback": [
    {{
      "question": "<the question that was asked>",
      "score": <0-100>,
      "feedback": "<2-3 sentence feedback on this specific answer, noting what was good and what could improve>"
    }}
  ]
}}

EVALUATION GUIDELINES:
- Be fair but honest. Avoid inflating or deflating scores.
- Technical accuracy: Did they demonstrate real understanding, or just buzzwords?
- Communication: Were answers structured (STAR method)? Were they concise or rambling?
- Confidence: Did they handle uncertainty well? Did they ask clarifying questions?
- Problem-solving: Did they show a logical approach? Did they consider edge cases?
- Strengths should cite specific things the candidate said or did well.
- Improvement tips should be actionable and specific, not generic advice.
- For perQuestionFeedback, include EVERY question that was asked during the interview.

SCORE GUIDE:
- 90-100: Exceptional — would be a top hire
- 75-89: Strong — clear hire
- 60-74: Decent — has potential but gaps
- 40-59: Below expectations — significant concerns
- 0-39: Poor — does not meet requirements
"""


def build_evaluation_prompt(transcript_entries: list, scoring_criteria: dict) -> str:
    limited_entries = transcript_entries[-50:] if len(transcript_entries) > 50 else transcript_entries

    transcript_text = ""
    for entry in limited_entries:
        speaker = "Interviewer (Alex)" if entry.get("speaker") == "ai" else "Candidate"
        content = entry.get("content", "")[:500]
        transcript_text += f"[{speaker}]: {content}\n"

    criteria_text = ""
    for key, weight in (scoring_criteria or {}).items():
        criteria_text += f"- {key}: weight {weight}%\n"

    if not criteria_text:
        criteria_text = "- technical: 30%\n- communication: 25%\n- problem_solving: 25%\n- confidence: 20%\n"

    return EVALUATION_PROMPT.format(
        transcript=transcript_text,
        criteria=criteria_text,
    )
