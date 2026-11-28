import json
import re
import logging
import random
from datetime import datetime
from app.llm.llm_client import llm
from app.llm.prompt_templates import (
    TECHNICAL_QUESTION_GENERATION_PROMPT,
    HR_QUESTION_GENERATION_PROMPT,
    FOLLOWUP_PROMPT,
)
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


def _fallback_resume_questions(
    job_role: str,
    resume_context: str,
    num_questions: int,
    interview_mode: str = "technical",
) -> list[dict]:
    """
    Generate short, 2-3 line fallback questions strictly matching the selected interview mode
    ('technical' or 'hr') when the LLM provider is temporarily rate-limited or unparseable.
    """
    mode = (interview_mode or "technical").strip().lower()
    if mode == "hr":
        hr_pool = [
            {
                "question_text": f"Walk me through your background and what motivated you to apply for this {job_role} role.",
                "question_type": "hr",
                "target_skills": ["Communication", "Motivation"],
                "difficulty": "easy",
            },
            {
                "question_text": "What are your top two strengths, and what is one area you are actively working to improve?",
                "question_type": "hr",
                "target_skills": ["Self-Awareness"],
                "difficulty": "easy",
            },
            {
                "question_text": "Tell me about a time you disagreed with a teammate during a project. How did you resolve it?",
                "question_type": "behavioral",
                "target_skills": ["Teamwork", "Conflict Resolution"],
                "difficulty": "medium",
            },
            {
                "question_text": "Describe a tight deadline you faced recently. How did you prioritize your tasks under pressure?",
                "question_type": "behavioral",
                "target_skills": ["Time Management"],
                "difficulty": "medium",
            },
            {
                "question_text": "Share a mistake or setback from a past project and what you changed afterward because of it.",
                "question_type": "behavioral",
                "target_skills": ["Accountability", "Growth Mindset"],
                "difficulty": "medium",
            },
            {
                "question_text": "If a manager gave you critical feedback you initially disagreed with, how would you respond?",
                "question_type": "situational",
                "target_skills": ["Adaptability", "Communication"],
                "difficulty": "medium",
            },
            {
                "question_text": f"Where do you see yourself growing over the next two years as a {job_role}?",
                "question_type": "hr",
                "target_skills": ["Career Vision"],
                "difficulty": "easy",
            },
            {
                "question_text": "Tell me about a time you took initiative beyond your assigned responsibilities to help your team.",
                "question_type": "behavioral",
                "target_skills": ["Ownership"],
                "difficulty": "medium",
            },
            {
                "question_text": "How do you stay organized and communicate progress when juggling multiple deliverables at once?",
                "question_type": "situational",
                "target_skills": ["Communication"],
                "difficulty": "easy",
            },
            {
                "question_text": "What kind of team culture and work environment helps you do your best work?",
                "question_type": "hr",
                "target_skills": ["Culture Fit"],
                "difficulty": "easy",
            },
        ]
        random.shuffle(hr_pool)
        return hr_pool[:num_questions]

    skills = _extract_skills_from_context(resume_context)
    s1 = skills[0] if len(skills) > 0 else "your main language"
    s2 = skills[1] if len(skills) > 1 else "databases"
    s3 = skills[2] if len(skills) > 2 else "APIs"
    s4 = skills[3] if len(skills) > 3 else "Docker"

    tech_pool = [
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
            "question_text": f"How does {s4} help in your development or deployment workflow, and how did you configure it?",
            "question_type": "technical",
            "target_skills": [s4],
            "difficulty": "easy",
        },
        {
            "question_text": "If a backend API started returning slow responses in production, what first three technical checks would you run?",
            "question_type": "technical",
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
            "question_text": f"What key performance or architecture trade-off did you make while building with {s1} and {s2}?",
            "question_type": "technical",
            "target_skills": [s1, s2],
            "difficulty": "medium",
        },
        {
            "question_text": f"What testing and debugging checks do you run before merging code changes in {s1}?",
            "question_type": "technical",
            "target_skills": [s1],
            "difficulty": "easy",
        },
        {
            "question_text": f"Explain how you prevent race conditions or duplicate requests when writing to {s2}.",
            "question_type": "technical",
            "target_skills": [s2],
            "difficulty": "medium",
        },
        {
            "question_text": f"If you rebuilt your main {job_role} project today, what single technical improvement would you make first?",
            "question_type": "technical",
            "target_skills": [s1, s3],
            "difficulty": "medium",
        },
    ]
    random.shuffle(tech_pool)
    return tech_pool[:num_questions]


def _build_selected_resume_context(
    resume_data: dict | None,
    resume_raw_text: str | None,
) -> tuple[str, list[str]]:
    """Build strict, clean context exclusively from the selected resume (never mixing old resumes)."""
    skills: list[str] = []
    parts: list[str] = []

    if isinstance(resume_data, dict):
        raw_skills = resume_data.get("skills") or []
        if isinstance(raw_skills, list):
            skills = [str(s).strip() for s in raw_skills if str(s).strip()]
        if skills:
            parts.append("Skills: " + ", ".join(skills))
        if resume_data.get("summary"):
            parts.append("Summary: " + str(resume_data["summary"])[:320])
        exp_items = resume_data.get("experience") or []
        if isinstance(exp_items, list) and exp_items:
            exp_lines = []
            for item in exp_items[:4]:
                if isinstance(item, dict):
                    title = item.get("title") or item.get("role") or ""
                    company = item.get("company") or ""
                    hl = " ".join((item.get("highlights") or [])[:2])
                    line = f"- {title}" + (f" ({company})" if company else "") + (f": {hl}" if hl else "")
                    if line.strip("- :"):
                        exp_lines.append(line[:240])
            if exp_lines:
                parts.append("Projects & Experience:\n" + "\n".join(exp_lines))

    if not parts and resume_raw_text:
        parts.append(resume_raw_text[:1200])
    elif resume_raw_text and len("\n".join(parts)) < 450:
        parts.append("Resume Text:\n" + resume_raw_text[:900])

    context = "\n\n".join(parts).strip()
    if not skills and context:
        skills = _extract_skills_from_context(context)
    return context, skills


_DIFFICULTY_GUIDANCE = {
    "technical": {
        "easy": 'ALL questions must be EASY (beginner/fresher fundamentals, basic concepts, and straightforward usage of resume skills). Set every question difficulty to "easy".',
        "medium": 'ALL questions must be MEDIUM (practical implementation, debugging, API/database design, and real project trade-offs). Set every question difficulty to "medium".',
        "hard": 'ALL questions must be HARD (deep internals, concurrency, failure modes, performance bottlenecks, and complex production trade-offs on the listed resume stack). Set every question difficulty to "hard".',
        "mixed": "Mix difficulties progressively: start with easy fundamentals, move to medium project implementation, and finish with hard edge-case or architecture questions.",
    },
    "hr": {
        "easy": 'ALL questions must be EASY (warm foundational HR questions: background, motivation, strengths, preferred work style, and career goals). Set every question difficulty to "easy".',
        "medium": 'ALL questions must be MEDIUM (behavioral STAR-method scenarios: teamwork, handling tight deadlines, learning from feedback, and project ownership). Set every question difficulty to "medium".',
        "hard": 'ALL questions must be HARD (challenging leadership/conflict dilemmas: pushing back on stakeholders, resolving team friction, owning high-impact mistakes, and tough ethical trade-offs). Set every question difficulty to "hard".',
        "mixed": "Mix difficulties progressively from warm introductory HR questions (easy) to behavioral STAR scenarios (medium) and tough conflict/ownership dilemmas (hard).",
    },
}


class QuestionGenerator:

    async def generate_session_questions(
        self,
        session_id: str,
        user_id: str,
        job_role: str,
        job_description: str,
        num_questions: int = 5,
        interview_mode: str = "technical",
        difficulty_level: str = "medium",
        resume_data: dict | None = None,
        resume_raw_text: str | None = None,
    ) -> list[dict]:
        """
        Every session gets FRESH, SHORT (2-3 line) questions strictly grounded in the
        selected resume's exact skills and projects, tailored to 'technical' or 'hr' mode
        and the chosen difficulty_level ('easy', 'medium', 'hard', or 'mixed').
        """
        mode = (interview_mode or "technical").strip().lower()
        if mode not in ("technical", "hr"):
            mode = "technical"

        diff = (difficulty_level or "medium").strip().lower()
        if diff not in ("easy", "medium", "hard", "mixed"):
            diff = "medium"
        diff_guidance = _DIFFICULTY_GUIDANCE[mode][diff]

        # 1. Prefer the exact selected resume from PostgreSQL so older resumes in ChromaDB never leak in
        resume_context = ""
        allowed_skills_list: list[str] = []
        if resume_data or resume_raw_text:
            resume_context, allowed_skills_list = _build_selected_resume_context(resume_data, resume_raw_text)

        # Fallback to ChromaDB only when no specific resume was attached
        if not resume_context:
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
            allowed_skills_list = _extract_skills_from_context(resume_context)

        allowed_skills_str = ", ".join(allowed_skills_list[:35]) if allowed_skills_list else "General software engineering fundamentals"

        # 2. Mode-specific variation hints
        if mode == "hr":
            variation_hints = [
                "Focus on teamwork, collaboration, and handling disagreements.",
                "Emphasize self-awareness, strengths, weaknesses, and learning from setbacks.",
                "Prioritize motivation, role fit, and career goals.",
                "Focus on ownership, deadline pressure, and adaptability.",
            ]
            template = HR_QUESTION_GENERATION_PROMPT
        else:
            variation_hints = [
                "Focus on core concepts and clean API design using ONLY skills from the resume.",
                "Prioritize debugging, error handling, and databases listed in the resume.",
                "Emphasize hands-on implementation details from the candidate's listed projects.",
                "Focus on practical trade-offs, testing, and tools explicitly listed in the resume.",
            ]
            template = TECHNICAL_QUESTION_GENERATION_PROMPT

        variation_hint = random.choice(variation_hints)
        timestamp_seed = datetime.now().strftime("%Y%m%d%H%M")

        # 3. Build compact prompt strictly constrained to the selected resume's skills + difficulty level
        prompt = template.format(
            allowed_skills=allowed_skills_str,
            resume_context=resume_context[:1100],
            job_role=job_role,
            job_description=(job_description or job_role)[:200],
            difficulty_level=diff.upper(),
            difficulty_guidance=diff_guidance,
            num_questions=num_questions,
            variation_hint=variation_hint,
            session_seed=f"S-{mode}-{diff}-{timestamp_seed}-{session_id[:6]}",
        )

        collected: list[dict] = []
        try:
            response = await llm.ainvoke(prompt)
            collected = _parse_questions_json(response.content)
            if len(collected) >= num_questions:
                if diff in ("easy", "medium", "hard"):
                    for q in collected:
                        q["difficulty"] = diff
                logger.info(f"LLM generated {len(collected)} {mode}/{diff} questions for session {session_id}")
                return collected[:num_questions]
        except Exception as e:
            logger.warning(f"Primary {mode}/{diff} question generation failed: {e}")

        # 4. Compact retry if primary returned fewer than needed
        if len(collected) < num_questions:
            retry_qs = await self._retry_generation(
                job_role,
                job_description,
                resume_context,
                num_questions - len(collected),
                mode,
                allowed_skills_list,
                diff,
            )
            collected.extend(retry_qs)

        # 5. Top up deterministically using ONLY the selected resume's exact skills
        if len(collected) < num_questions:
            needed = num_questions - len(collected)
            logger.warning(
                f"LLM returned {len(collected)}/{num_questions} {mode}/{diff} questions; "
                f"topping up {needed} resume-grounded fallback questions."
            )
            skill_ctx = ("Skills: " + ", ".join(allowed_skills_list)) if allowed_skills_list else resume_context
            fb = _fallback_resume_questions(job_role, skill_ctx, needed, mode)
            if diff in ("easy", "medium", "hard"):
                for q in fb:
                    q["difficulty"] = diff
            collected.extend(fb)

        return collected[:num_questions]

    async def _retry_generation(
        self,
        job_role: str,
        job_description: str,
        resume_context: str,
        num_questions: int,
        interview_mode: str = "technical",
        allowed_skills: list[str] | None = None,
        difficulty_level: str = "medium",
    ) -> list[dict]:
        """Ultra-compact retry prompt strictly restricted to the selected resume's skills and difficulty."""
        skills = ", ".join((allowed_skills or _extract_skills_from_context(resume_context))[:14])
        diff = difficulty_level if difficulty_level in ("easy", "medium", "hard", "mixed") else "medium"
        if interview_mode == "hr":
            retry_prompt = (
                f"Generate {num_questions} short {diff.upper()}-level HR / behavioral interview questions (1-2 sentences, max 28 words each; "
                f"no coding questions — cover teamwork, motivation, conflict, strengths, deadlines) for a {job_role} candidate. "
                f"Only mention technologies from this list if referencing background: {skills}. "
                f'Return ONLY a compact JSON array: [{{"question_text":"...","question_type":"hr","target_skills":["Communication"],"difficulty":"{diff if diff != "mixed" else "medium"}"}}]'
            )
        else:
            retry_prompt = (
                f"Generate {num_questions} short {diff.upper()}-level TECHNICAL interview questions (1-2 sentences, max 28 words each; no HR questions) "
                f"for a {job_role} candidate. STRICT RULE: ask ONLY about skills in this exact list: {skills}. "
                f"Do NOT ask about any framework or tool outside that list. "
                f'Return ONLY a compact JSON array: [{{"question_text":"...","question_type":"technical","target_skills":["..."],"difficulty":"{diff if diff != "mixed" else "medium"}"}}]'
            )
        try:
            response = await llm.ainvoke(retry_prompt)
            parsed = _parse_questions_json(response.content)
            if parsed:
                logger.info(f"Retry generated {len(parsed)} {interview_mode} questions")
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
        interview_mode: str = "technical",
    ) -> str:
        """
        LLM generates a short (2-3 line) contextual follow-up question matching technical or HR mode.
        """
        weak_areas = [
            dim for dim in ["accuracy", "clarity", "depth", "relevance"]
            if score_data.get(f"{dim}_score", 10) < 6.0
        ]
        role_label = f"{job_role} HR" if (interview_mode or "").lower() == "hr" else f"{job_role} technical"

        prompt = FOLLOWUP_PROMPT.format(
            job_role=role_label,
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

        if (interview_mode or "").lower() == "hr":
            return (
                "Could you share one specific situation, the exact action you took, "
                "and what outcome came from it?"
            )
        return (
            "In simple terms, can you walk me through a concrete example from one of your projects "
            "that shows how you applied this concept?"
        )


question_generator = QuestionGenerator()
