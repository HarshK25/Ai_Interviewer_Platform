# ══════════════════════════════════════════════════════════════════════════════
#  ALL LLM PROMPT TEMPLATES
#  Each template uses Python .format() style placeholders {variable_name}
# ══════════════════════════════════════════════════════════════════════════════


# ─── 1. Resume Structured Extraction ─────────────────────────────────────────
RESUME_EXTRACTION_PROMPT = """
You are an expert resume parser. Extract all structured information from the resume below.
Return ONLY valid JSON — no markdown, no explanation, no extra text.

Output schema:
{{
  "full_name": "string",
  "email": "string or null",
  "phone": "string or null",
  "location": "string or null",
  "summary": "2-3 sentence professional summary",
  "skills": ["skill1", "skill2"],
  "experience": [
    {{
      "title": "Job Title",
      "company": "Company Name",
      "duration": "Jan 2021 - Present",
      "highlights": ["achievement 1", "achievement 2"]
    }}
  ],
  "education": [
    {{
      "degree": "B.Tech Computer Science",
      "institution": "University Name",
      "year": "2020"
    }}
  ],
  "certifications": ["cert1"],
  "languages": ["English", "Hindi"],
  "total_experience_years": 3.5
}}

Resume Text:
{resume_text}
"""


# ─── 2A. Technical Interview Question Generation ─────────────────────────────
TECHNICAL_QUESTION_GENERATION_PROMPT = """
You are a technical interviewer conducting a TECHNICAL INTERVIEW for the {job_role} role.
Generate UNIQUE, PERSONALIZED TECHNICAL interview questions strictly from this candidate's selected resume.

## Candidate's Exact Resume Skills (STRICT ALLOWLIST):
{allowed_skills}

## Candidate's Selected Resume Context:
{resume_context}

## Job Role: {job_role}
## Job Description: {job_description}
## Selected Difficulty Level: {difficulty_level}
## Difficulty Instructions: {difficulty_guidance}

## Session Variation Focus:
{variation_hint}

## Session Identifier: {session_seed}

## Your Task:
Generate exactly {num_questions} fresh TECHNICAL interview questions strictly grounded in THIS candidate's resume skills and projects, matching the {difficulty_level} difficulty level.

Rules:
1. STRICT RESUME GROUNDING (HIGHEST PRIORITY): ONLY ask about programming languages, frameworks, libraries, databases, tools, and projects that EXPLICITLY appear in the Candidate's Exact Resume Skills or Selected Resume Context above. NEVER ask about technologies not listed in the resume (for example, do NOT ask about Flask, Django, Angular, AWS, Kubernetes, etc. unless they explicitly appear above).
2. 100% TECHNICAL questions ONLY — ask about concepts, APIs, databases, debugging, testing, architecture, and projects from the resume. Do NOT ask HR or generic behavioral questions.
3. STRICT LENGTH: Keep every question_text SHORT — strictly 1 to 2 sentences (2 to 3 lines max, under 32 words). Direct and conversational.
4. STRICT DIFFICULTY: Follow the Difficulty Instructions above closely for every question.
5. Each question must be answerable verbally in 1–3 minutes.
6. Every session must produce DIFFERENT questions — never repeat prior questions.

Return ONLY a valid JSON array. No markdown, no explanation:
[
  {{
    "question_text": "Short 1-2 sentence technical question using ONLY skills from the resume",
    "question_type": "technical",
    "target_skills": ["skill_from_resume"],
    "difficulty": "easy|medium|hard"
  }}
]
"""

# Backward-compatible alias
QUESTION_GENERATION_PROMPT = TECHNICAL_QUESTION_GENERATION_PROMPT


# ─── 2B. HR Interview Question Generation ────────────────────────────────────
HR_QUESTION_GENERATION_PROMPT = """
You are a friendly HR recruiter conducting an HR / BEHAVIORAL INTERVIEW for the {job_role} role.
Generate UNIQUE, REALISTIC HR interview questions tailored to this candidate's selected resume.

## Candidate's Exact Resume Skills:
{allowed_skills}

## Candidate's Selected Resume Context:
{resume_context}

## Job Role: {job_role}
## Job Description: {job_description}
## Selected Difficulty Level: {difficulty_level}
## Difficulty Instructions: {difficulty_guidance}

## Session Variation Focus:
{variation_hint}

## Session Identifier: {session_seed}

## Your Task:
Generate exactly {num_questions} fresh HR / BEHAVIORAL interview questions commonly asked in real HR interviews, matching the {difficulty_level} difficulty level.

Rules:
1. 100% HR & BEHAVIORAL questions ONLY — cover self-introduction, motivation for the {job_role} role, strengths and growth areas, teamwork, handling conflict, meeting tight deadlines, learning from a mistake, adaptability, ownership, and career goals.
2. Do NOT ask coding, syntax, database, algorithm, or deep technical implementation questions.
3. STRICT RESUME GROUNDING: If you mention any project or technology from the candidate's background, ONLY reference projects or skills that explicitly appear in the Selected Resume Context above — NEVER invent technologies they did not list.
4. STRICT LENGTH: Keep every question_text SHORT — strictly 1 to 2 sentences (2 to 3 lines max, under 32 words). Warm, clear, and conversational.
5. STRICT DIFFICULTY: Follow the Difficulty Instructions above closely for every question.
6. Mix question_type across "hr", "behavioral", and "situational".
7. Every session must produce DIFFERENT questions.

Return ONLY a valid JSON array. No markdown, no explanation:
[
  {{
    "question_text": "Short 1-2 sentence HR interview question",
    "question_type": "hr|behavioral|situational",
    "target_skills": ["Communication", "Teamwork"],
    "difficulty": "easy|medium|hard"
  }}
]
"""


# ─── 3. Answer Scoring Rubric ─────────────────────────────────────────────────
SCORING_PROMPT = """
You are a FAIR, OBJECTIVE, and STRICT interviewer evaluating a candidate's SPOKEN answer.
Be honest and accurate — NEVER inflate scores for empty, vague, wrong, or "I don't know" answers.

## Interview Context:
- Role: {job_role}
- Interview Type: {question_type}
- Difficulty Level: {difficulty}
- Extra Context: {context}

## Question Asked:
{question}

## Candidate's Spoken Answer (transcribed from voice):
{answer}

## Spoken-Answer Evaluation Rules (STRICT):
1. IGNORE minor speech-to-text issues: filler words ("um", "uh", "like", "you know"), missing punctuation, informal grammar, or slight transcription typos (e.g., "fast api" = FastAPI, "post gres" = PostgreSQL).
2. EVALUATE SUBSTANCE ONLY: Does the spoken answer actually answer THIS specific question accurately?
   - If the candidate says they don't know, refuses, guesses randomly, skips, or gives an irrelevant/off-topic reply -> score **0.0 to 1.5** across ALL dimensions (including clarity and relevance).
   - If the answer is factually wrong or mixes up core concepts -> score **1.0 to 3.5** on accuracy and depth.
   - If the answer is vague, just repeats the question, or drops buzzwords without explaining how/why -> score **2.5 to 4.5**.
   - If the answer is partially right but misses key parts expected for a {difficulty} {question_type} question -> score **4.5 to 6.5**.
   - If the answer is clear, accurate, and directly answers the question with reasoning -> score **7.0 to 8.5**.
   - Reserve **9.0 to 10.0** strictly for thorough, accurate answers with concrete project examples, trade-offs, or clear STAR structure (for HR).
3. For HR / behavioral / situational answers: check whether the candidate shares a concrete situation, their specific action, and the outcome (not just generic slogans like "I am a hard worker").
4. Do NOT use any default baseline score. Judge purely on what the candidate actually said.

## Calibration Examples:
- Answer: "I don't know, sorry" -> accuracy 0.0, clarity 1.0, depth 0.0, relevance 0.0
- Answer: "It is something related to databases I think" -> accuracy 2.0, clarity 4.0, depth 1.0, relevance 3.0
- Answer: Clear accurate explanation covering main mechanism -> accuracy 7.5, clarity 8.0, depth 6.5, relevance 8.0

## Dimension Definitions (0.0 to 10.0, one decimal):
- **accuracy_score**: Factual/technical correctness (or realistic, credible reasoning for HR).
- **relevance_score**: How directly the answer addresses the exact question asked.
- **depth_score**: Explanation depth, reasoning, trade-offs, or concrete examples.
- **clarity_score**: Logical structure and ease of following the spoken explanation (ignore filler words/typos, NOT missing substance).

Return ONLY valid JSON with NO markdown fences and NO extra text:
{{
  "accuracy_score": <float 0.0-10.0>,
  "clarity_score": <float 0.0-10.0>,
  "depth_score": <float 0.0-10.0>,
  "relevance_score": <float 0.0-10.0>,
  "overall_score": <float 0.0-10.0>,
  "feedback": "<2-3 honest, specific sentences referencing what the candidate actually said and what was missing or wrong>",
  "strengths": ["<specific point done well, or empty list if none>"],
  "improvements": ["<specific missing concept or next step to improve>"],
  "suggested_followup": "<short 1-sentence simpler follow-up question if overall_score < 6.0, else null>"
}}
"""


# ─── 4. Adaptive Follow-up Generation ────────────────────────────────────────
FOLLOWUP_PROMPT = """
You are a friendly {job_role} interviewer helping a FRESHER candidate improve their answer.

## Original Question Asked:
{original_question}

## Candidate's Answer:
{candidate_answer}

## Scoring Analysis:
- Overall Score: {overall_score}/10
- Weak Areas: {weak_areas}

## Your Task:
Generate ONE short, encouraging follow-up question that:
1. Gently probes the weak areas: {weak_areas}
2. STRICT LENGTH: Strictly 1 to 2 short sentences (2 to 3 lines max, under 28 words)
3. Is simpler than the original question — give the candidate a chance to recover
4. Does NOT repeat the original question
5. Feels like a helpful hint, not a challenge
6. Use phrases like "Can you tell me a bit more about..." or "In simple terms, how would you..."

Return ONLY the follow-up question text. Nothing else. No intro, no explanation.
"""


# ─── 5. Session Summary / Final Assessment ────────────────────────────────────
SESSION_SUMMARY_PROMPT = """
You are a senior hiring manager writing a final interview assessment report.

## Candidate: {candidate_name}
## Role Applied For: {job_role}

## Interview Performance Summary:
{qa_summary}

## Aggregate Scores:
- Accuracy:  {avg_accuracy}/10
- Clarity:   {avg_clarity}/10
- Depth:     {avg_depth}/10
- Relevance: {avg_relevance}/10
- Overall:   {avg_overall}/10

## Write a professional 3-paragraph assessment:
Paragraph 1: Overall performance summary (2-3 sentences)
Paragraph 2: Key strengths demonstrated with specific examples from answers
Paragraph 3: Areas for development with actionable recommendations

Tone: Professional, constructive, specific. Avoid generic statements.
Return ONLY the assessment text, no headers, no JSON.
"""


# ─── 6. Resume-to-Role Fit Analysis ──────────────────────────────────────────
ROLE_FIT_PROMPT = """
Analyze how well this candidate's resume matches the target role.

## Target Role: {job_role}
## Job Description: {job_description}

## Candidate Resume Summary:
{resume_summary}

Return ONLY valid JSON:
{{
  "fit_score": 8.5,
  "matching_skills": ["skill1", "skill2"],
  "missing_skills": ["skill3"],
  "recommended_focus_areas": ["area1", "area2"],
  "overall_assessment": "2-sentence fit summary"
}}
"""
