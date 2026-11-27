import json
import re
import logging
import random
from datetime import datetime
from app.llm.llm_client import llm
from app.llm.prompt_templates import QUESTION_GENERATION_PROMPT, FOLLOWUP_PROMPT
from app.vector_store.chroma_client import chroma_client

logger = logging.getLogger(__name__)


def _extract_skills_from_context(resume_context: str) -> list[str]:
    """Pull a few concrete skills/technologies from retrieved resume text for fallback grounding."""
    m = re.search(r"Skills:\s*(.+)", resume_context, re.IGNORECASE)
    if m:
        items = [s.strip(" .•;") for s in re.split(r"[,|•]+", m.group(1)) if s.strip()]
        if items:
            return items[:12]
    known = [
        "Python", "Java", "FastAPI", "Spring Boot", "React", "TypeScript", "PostgreSQL",
        "MySQL", "Redis", "Docker", "Kafka", "RabbitMQ", "LangChain", "ChromaDB", "SQL",
        "REST APIs", "Microservices", "Git", "Node.js", "MongoDB",
    ]
    found = [k for k in known if re.search(rf"\b{re.escape(k)}\b", resume_context, re.I)]
    return found or ["Python", "SQL", "REST APIs", "Git"]


def _parse_questions_json(raw: str) -> list[dict]:
    """
    Resilient parser for LLM question arrays.
    Handles markdown fences, trailing commas, truncated arrays, and numbered plain-text fallback.
    """
    if not raw:
        return []
    cleaned = re.sub(r"```(?:json)?\s*", "", raw).replace("```", "").strip()

    # 1. Direct JSON array parse
    arr_match = re.search(r"\[.*\]", cleaned, re.DOTALL)
    if arr_match:
        candidate = arr_match.group()
        for text in (candidate, re.sub(r",\s*([}\]])", r"\1", candidate)):
            try:
                parsed = json.loads(text)
                if isinstance(parsed, list):
                    valid = [q for q in parsed if isinstance(q, dict) and q.get("question_text")]
                    if valid:
                        return valid
            except json.JSONDecodeError:
                pass

    # 2. Salvage individual JSON objects from a truncated or slightly malformed array
    decoder = json.JSONDecoder()
    salvaged: list[dict] = []
    idx = 0
    while idx < len(cleaned):
        brace = cleaned.find("{", idx)
        if brace == -1:
            break
        try:
            obj, end = decoder.raw_decode(cleaned, brace)
            if isinstance(obj, dict) and obj.get("question_text"):
                salvaged.append(obj)
            idx = end
        except json.JSONDecodeError:
            idx = brace + 1
    if salvaged:
        return salvaged

    # 3. Salvage quoted "question_text": "..." pairs via regex if JSON broke inside an object
    qt_matches = re.findall(r'"question_text"\s*:\s*"([^"]{12,400})"', cleaned)
    if qt_matches:
        return [
            {
                "question_text": qt.strip(),
                "question_type": "technical" if i % 2 == 0 else "behavioral",
                "target_skills": [],
                "difficulty": "medium",
            }
            for i, qt in enumerate(qt_matches)
        ]

    # 4. Salvage numbered plain-text lines ("1. How did you...?")
    lines = [
        re.sub(r"^\s*\d+[\).\-\:]\s*", "", ln).strip().strip('"')
        for ln in cleaned.splitlines()
        if re.match(r"^\s*\d+[\).\-\:]\s+.+\?", ln)
    ]
    if lines:
        return [
            {
                "question_text": ln,
                "question_type": "technical" if i % 2 == 0 else "behavioral",
                "target_skills": [],
                "difficulty": "medium",
            }
            for i, ln in enumerate(lines)
        ]

    return []


def _fallback_resume_questions(job_role: str, resume_context: str, num_questions: int) -> list[dict]:
    """
    Generate short, 2-3 line resume-grounded fallback questions when the LLM provider
    is temporarily rate-limited (429) or returns unparseable output.
    """
    skills = _extract_skills_from_context(resume_context)
    s1 = skills[0] if len(skills) > 0 else "your main language"
    s2 = skills[1] if len(skills) > 1 else "databases"
    s3 = skills[2] if len(skills) > 2 else "APIs"
    s4 = skills[3] if len(skills) > 3 else "testing"

    pool = [
        {
            "question_text": f"In your projects using {s1}, what was the trickiest bug you solved and how did you trace it?",
            "question_type": "technical",
            "target_skills": [s1],
            "difficulty": "easy",
        },
        {
            "question_text": f"How did you design data storage or queries with {s2} to keep responses fast and reliable?",
            "question_type": "technical",
            "target_skills": [s2],
            "difficulty": "medium",
        },
        {
            "question_text": f"Walk me through how you structured {s3} in one of your recent {job_role} projects.",
            "question_type": "technical",
            "target_skills": [s3],
            "difficulty": "easy",
        },
        {
            "question_text": f"Tell me about a time you had to learn {s4} quickly for a deadline. How did you approach it?",
            "question_type": "behavioral",
            "target_skills": [s4],
            "difficulty": "easy",
        },
        {
            "question_text": f"If an API you built started returning slow responses in production, what first three checks would you run?",
            "question_type": "situational",
            "target_skills": [s1, s2],
            "difficulty": "medium",
        },
        {
            "question_text": f"How do you handle authentication, input validation, and error responses in a {job_role} service?",
            "question_type": "technical",
            "target_skills": [s1, s3],
            "difficulty": "medium",
        },
        {
            "question_text": "Describe a project feature where you had to make a trade-off between simplicity and performance.",
            "question_type": "behavioral",
            "target_skills": [s1],
            "difficulty": "medium",
        },
        {
            "question_text": f"What testing or debugging workflow do you follow before merging changes involving {s1} and {s2}?",
            "question_type": "technical",
            "target_skills": [s1, s2],
            "difficulty": "easy",
        },
        {
            "question_text": "Tell me about a disagreement or code review feedback that improved your final implementation.",
            "question_type": "behavioral",
            "target_skills": ["Communication"],
            "difficulty": "easy",
        },
        {
            "question_text": f"If you were rebuilding your favorite project from scratch today for a {job_role} role, what one change would you make?",
            "question_type": "situational",
            "target_skills": [s1, s3],
            "difficulty": "medium",
        },
    ]
    random.shuffle(pool)
    return pool[:num_questions]


class QuestionGenerator:

    async def generate_session_questions(
        self,
        session_id: str,
        user_id: str,
        job_role: str,
        job_description: str,
        num_questions: int = 5,
    ) -> list[dict]:
        """
        Every session gets FRESH, SHORT (2-3 line), resume-grounded questions generated by LLM,
        with resilient JSON recovery and rate-limit fallback so session creation never breaks.
        """
        # 1. Retrieve candidate resume context from ChromaDB
        try:
            resume_results = chroma_client.query_resume(
                query=f"{job_role} skills experience projects",
                user_id=user_id,
                n_results=5,
            )
            resume_context = (
                "\n\n".join(resume_results["documents"][0])
                if resume_results.get("documents") and resume_results["documents"][0]
                else "No resume data available"
            )
        except Exception as e:
            logger.warning(f"Could not fetch resume context: {e}")
            resume_context = "No resume data available"

        # 2. Generate a variation hint to ensure different questions every session
        variation_hints = [
            "Focus on core concepts and clean code decisions.",
            "Emphasize behavioral and teamwork scenarios.",
            "Prioritize problem-solving and debugging approaches.",
            "Focus on project ownership and practical delivery.",
            "Emphasize hands-on backend and API fundamentals.",
            "Focus on clear explanations and practical trade-offs.",
        ]
        variation_hint = random.choice(variation_hints)
        timestamp_seed = datetime.now().strftime("%Y%m%d%H%M")

        # 3. Build compact prompt (keeps token count well inside Groq free-tier TPM & max_tokens)
        prompt = QUESTION_GENERATION_PROMPT.format(
            resume_context=resume_context[:900],
            job_role=job_role,
            job_description=(job_description or job_role)[:200],
            num_questions=num_questions,
            variation_hint=variation_hint,
            session_seed=f"S-{timestamp_seed}-{session_id[:6]}",
        )

        collected: list[dict] = []
        try:
            response = await llm.ainvoke(prompt)
            collected = _parse_questions_json(response.content)
            if len(collected) >= num_questions:
                logger.info(f"LLM generated {len(collected)} fresh questions for session {session_id}")
                return collected[:num_questions]
        except Exception as e:
            logger.warning(f"Primary question generation failed: {e}")

        # 4. Compact retry if primary returned fewer than needed
        if len(collected) < num_questions:
            retry_qs = await self._retry_generation(
                job_role, job_description, resume_context, num_questions - len(collected)
            )
            collected.extend(retry_qs)

        # 5. Top up deterministically from resume skills if Groq hit 429 or truncated
        if len(collected) < num_questions:
            needed = num_questions - len(collected)
            logger.warning(
                f"LLM returned {len(collected)}/{num_questions} questions; "
                f"topping up {needed} resume-grounded questions."
            )
            collected.extend(_fallback_resume_questions(job_role, resume_context, needed))

        return collected[:num_questions]

    async def _retry_generation(
        self,
        job_role: str,
        job_description: str,
        resume_context: str,
        num_questions: int,
    ) -> list[dict]:
        """Ultra-compact retry prompt (low token footprint)."""
        skills = ", ".join(_extract_skills_from_context(resume_context)[:8])
        retry_prompt = (
            f"Generate {num_questions} short interview questions (1-2 sentences, max 28 words each) "
            f"for a {job_role} fresher with skills: {skills}. "
            f'Return ONLY a compact JSON array: [{{"question_text":"...","question_type":"technical|behavioral","target_skills":["..."],"difficulty":"easy|medium"}}]'
        )
        try:
            response = await llm.ainvoke(retry_prompt)
            parsed = _parse_questions_json(response.content)
            if parsed:
                logger.info(f"Retry generated {len(parsed)} questions")
                return parsed[:num_questions]
        except Exception as e:
            logger.warning(f"Retry generation failed: {e}")
        return []

    async def generate_followup(
        self,
        original_question: str,
        candidate_answer: str,
        score_data: dict,
        job_role: str,
    ) -> str:
        """
        LLM generates a short (2-3 line) contextual follow-up question targeting weak score areas.
        """
        weak_areas = [
            dim for dim in ["accuracy", "clarity", "depth", "relevance"]
            if score_data.get(f"{dim}_score", 10) < 6.0
        ]

        prompt = FOLLOWUP_PROMPT.format(
            job_role=job_role,
            original_question=original_question,
            candidate_answer=candidate_answer[:800],
            weak_areas=", ".join(weak_areas) or "depth and specificity",
            overall_score=score_data.get("overall_score", 5.0),
        )
        try:
            response = await llm.ainvoke(prompt)
            text = response.content.strip().strip('"')
            if text:
                return text
        except Exception as e:
            logger.warning(f"Follow-up generation failed: {e}")

        return (
            "In simple terms, can you walk me through a concrete example from one of your projects "
            "that shows how you applied this concept?"
        )


question_generator = QuestionGenerator()
