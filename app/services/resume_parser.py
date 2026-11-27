import io
import json
import re
import logging
import pymupdf as fitz                   # PyMuPDF (use pymupdf import to suppress deprecation warning)
from docx import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from app.llm.llm_client import llm
from app.llm.prompt_templates import RESUME_EXTRACTION_PROMPT

logger = logging.getLogger(__name__)

# Known section headings used to segment raw resume text cleanly
_SECTION_HEADERS = {
    "SUMMARY",
    "PROFESSIONAL SUMMARY",
    "OBJECTIVE",
    "CAREER OBJECTIVE",
    "PROFILE",
    "TECHNICAL SKILLS",
    "SKILLS",
    "CORE SKILLS",
    "CORE COMPETENCIES",
    "TECHNOLOGIES",
    "SKILLS AND TECHNOLOGIES",
    "PROJECTS",
    "PERSONAL PROJECTS",
    "ACADEMIC PROJECTS",
    "KEY PROJECTS",
    "EXPERIENCE",
    "WORK EXPERIENCE",
    "PROFESSIONAL EXPERIENCE",
    "INTERNSHIPS",
    "EMPLOYMENT",
    "EDUCATION",
    "ACADEMIC BACKGROUND",
    "CERTIFICATIONS",
    "CERTIFICATES",
    "LICENSES AND CERTIFICATIONS",
    "ACHIEVEMENTS",
    "ACHIEVEMENTS AND ACTIVITIES",
    "HONORS AND AWARDS",
    "AWARDS",
    "ACTIVITIES",
    "EXTRACURRICULAR ACTIVITIES",
    "PUBLICATIONS",
    "LANGUAGES",
}

# Broad technical skill lexicon for capturing skills mentioned in project/experience bullets
_SKILL_LEXICON = [
    "Java", "Core Java", "Python", "SQL", "JavaScript", "TypeScript", "C++", "C#", "Go", "Rust", "Kotlin",
    "Spring Boot", "Spring Data JPA", "Spring Security", "Hibernate", "FastAPI", "Django", "Flask",
    "React", "Next.js", "Vue.js", "Angular", "Node.js", "Express", "Tailwind CSS", "HTML", "CSS",
    "PostgreSQL", "MySQL", "MongoDB", "Redis", "SQLite", "Oracle", "Elasticsearch",
    "Apache Kafka", "Kafka", "RabbitMQ", "Celery", "WebSockets", "REST APIs", "GraphQL", "gRPC",
    "Microservices", "Event-Driven Architecture", "JWT", "OAuth2", "OOP", "Collections", "Multithreading",
    "Docker", "Kubernetes", "Testcontainers", "GitHub Actions", "CI/CD", "Git", "GitHub", "Maven", "Gradle",
    "JUnit", "Mockito", "Pytest", "Postman", "Linux", "AWS", "GCP", "Azure", "Nginx",
    "LangChain", "RAG", "ChromaDB", "Whisper", "OpenAI", "Groq", "Gemini", "Hugging Face",
    "PyTorch", "TensorFlow", "Scikit-learn", "Pandas", "NumPy", "SQLAlchemy",
    "Resilience4j", "Razorpay", "Stripe", "Data Structures and Algorithms", "DBMS",
    "Operating Systems", "Computer Networks", "Design Patterns", "Idempotency",
    "Optimistic Locking", "Transactional Outbox", "System Design", "Generative AI",
]


def _is_section_header(line: str) -> str | None:
    cleaned = re.sub(r"[:\-\|]+$", "", line.strip()).strip().upper()
    if cleaned in _SECTION_HEADERS:
        return cleaned
    return None


def _split_sections(raw_text: str) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {"HEADER": []}
    current = "HEADER"
    for raw_line in raw_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        hdr = _is_section_header(line)
        if hdr:
            current = hdr
            sections.setdefault(current, [])
        else:
            sections.setdefault(current, []).append(line)
    return sections


def _dedupe_skills(skills: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for raw in skills:
        s = re.sub(r"\s+", " ", str(raw)).strip(" .•-–—|;:")
        if not s or len(s) > 65 or (s.startswith("(") and s.endswith(")")):
            continue
        key = s.lower()
        # Avoid redundant "kafka" when "apache kafka" is already present
        if key == "kafka" and "apache kafka" in seen:
            continue
        if key not in seen:
            seen.add(key)
            out.append(s)
    return out


def _split_skill_items(text: str) -> list[str]:
    """Split a comma/pipe/bullet/slash skill string without breaking parentheticals like 'GitHub Actions (CI/CD)'."""
    items: list[str] = []
    buf: list[str] = []
    depth = 0
    # Split space-padded slashes ("Python / Java / SQL") outside parens while preserving "CI/CD"
    normalized = re.sub(r"\s+/\s+", ", ", text)
    for ch in normalized:
        if ch == "(":
            depth += 1
            buf.append(ch)
        elif ch == ")":
            depth = max(0, depth - 1)
            buf.append(ch)
        elif depth == 0 and ch in ",;|•":
            item = "".join(buf).strip()
            if item:
                items.append(item)
            buf = []
        else:
            buf.append(ch)
    tail = "".join(buf).strip()
    if tail:
        items.append(tail)
    return items


def _extract_skills_deterministic(raw_text: str, sections: dict[str, list[str]]) -> list[str]:
    extracted: list[str] = []

    # 1. Parse dedicated Skills / Technical Skills section (handles wrapped lines & category prefixes)
    skill_section_lines: list[str] = []
    for key, lines in sections.items():
        if "SKILL" in key or key in ("TECHNOLOGIES", "CORE COMPETENCIES"):
            skill_section_lines.extend(lines)

    if skill_section_lines:
        # Join wrapped lines that don't start with a new "Category - ..." or "Category: ..." prefix
        merged_lines: list[str] = []
        cat_re = re.compile(r"^[A-Za-z][A-Za-z0-9 &/()]{1,34}\s*(?:[:\-–—])\s+")
        for line in skill_section_lines:
            if cat_re.match(line) or not merged_lines:
                merged_lines.append(line)
            else:
                merged_lines[-1] = merged_lines[-1].rstrip(", ") + ", " + line

        for line in merged_lines:
            body = cat_re.sub("", line, count=1).strip()
            extracted.extend(_split_skill_items(body))

    # 2. Parse inline "Tech stack - ..." / "Technologies: ..." lines in Projects / Experience
    tech_line_re = re.compile(
        r"^(?:tech\s*stack|technologies|tools(?:\s*used)?|stack)\s*[:\-–—]\s*(.+)$",
        re.IGNORECASE,
    )
    for line in raw_text.splitlines():
        m = tech_line_re.match(line.strip())
        if m:
            extracted.extend(_split_skill_items(m.group(1)))

    # 3. Scan full text against known lexicon for technologies mentioned in bullet points
    for term in _SKILL_LEXICON:
        escaped = re.escape(term)
        if re.search(rf"(?<![A-Za-z0-9+#]){escaped}(?![A-Za-z0-9+#])", raw_text, re.IGNORECASE):
            extracted.append(term)

    return _dedupe_skills(extracted)


def _extract_deterministic_profile(raw_text: str) -> dict:
    sections = _split_sections(raw_text)
    header_lines = sections.get("HEADER", [])

    full_name = header_lines[0] if header_lines else "Candidate"
    email_match = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", raw_text)
    phone_match = re.search(r"(?:\+?\d{1,3}[\s\-]?)?\d{10}", raw_text)

    summary_lines = (
        sections.get("PROFESSIONAL SUMMARY")
        or sections.get("SUMMARY")
        or sections.get("PROFILE")
        or sections.get("OBJECTIVE")
        or []
    )
    summary = " ".join(summary_lines).strip() if summary_lines else raw_text[:300].strip()

    skills = _extract_skills_deterministic(raw_text, sections)

    # Extract Education rows
    education = []
    edu_lines = sections.get("EDUCATION") or sections.get("ACADEMIC BACKGROUND") or []
    i = 0
    while i < len(edu_lines):
        line = edu_lines[i]
        year_m = re.search(r"(\d{4}\s*[-–—]\s*(?:\d{4}|Present)|\b\d{4}\b)", line)
        year = year_m.group(1) if year_m else ""
        degree = line.replace(year, "").strip(" |-–—") if year else line
        institution = ""
        if i + 1 < len(edu_lines) and not re.search(r"\b(bachelor|master|b\.?tech|m\.?tech|b\.?sc|m\.?sc|higher secondary|high school|diploma)\b", edu_lines[i + 1], re.I):
            institution = edu_lines[i + 1]
            i += 2
        else:
            i += 1
        if degree:
            education.append({"degree": degree, "institution": institution, "year": year})

    # Extract Experience or Projects as structured entries
    experience = []
    exp_lines = (
        sections.get("EXPERIENCE")
        or sections.get("WORK EXPERIENCE")
        or sections.get("PROFESSIONAL EXPERIENCE")
        or sections.get("INTERNSHIPS")
        or sections.get("PROJECTS")
        or sections.get("PERSONAL PROJECTS")
        or []
    )
    current_entry: dict | None = None
    for line in exp_lines:
        is_bullet = line.startswith(("•", "-", "*", "▪"))
        is_tech = bool(re.match(r"^(?:tech\s*stack|technologies|stack)\s*[:\-–—]", line, re.I))
        if not is_bullet and not is_tech and len(line) < 95:
            if current_entry:
                experience.append(current_entry)
            title = re.sub(r"\s*\|\s*GitHub.*$", "", line, flags=re.I).strip()
            current_entry = {"title": title, "company": "Project" if "PROJECTS" in sections else "", "duration": "", "highlights": []}
        elif current_entry is not None:
            current_entry["highlights"].append(line.lstrip("•-*▪ ").strip())
    if current_entry:
        experience.append(current_entry)

    # Extract Certifications
    cert_lines = sections.get("CERTIFICATIONS") or sections.get("CERTIFICATES") or []
    certifications = [c.lstrip("•-*▪ ").strip() for c in cert_lines if c.strip()]

    return {
        "full_name": full_name,
        "email": email_match.group(0) if email_match else None,
        "phone": phone_match.group(0) if phone_match else None,
        "location": None,
        "summary": summary,
        "skills": skills,
        "experience": experience,
        "education": education,
        "certifications": certifications,
    }


def _safe_parse_llm_json(content: str) -> dict | None:
    if not content:
        return None
    cleaned = re.sub(r"```json\s*|\s*```", "", content).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    try:
        data = json.loads(cleaned)
        return data if isinstance(data, dict) else None
    except json.JSONDecodeError:
        # Try escaping raw control characters inside JSON strings
        try:
            sanitized = re.sub(r"[\x00-\x1f]", " ", cleaned)
            data = json.loads(sanitized)
            return data if isinstance(data, dict) else None
        except json.JSONDecodeError:
            return None


class ResumeParser:

    def __init__(self):
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=600,
            chunk_overlap=100,
            separators=["\n\n", "\n", ". ", " "],
        )

    def extract_text(self, file_bytes: bytes, filename: str) -> str:
        """Extract raw text from PDF or DOCX file."""
        fname = filename.lower()
        if fname.endswith(".pdf"):
            doc = fitz.open(stream=file_bytes, filetype="pdf")
            text = "\n".join(page.get_text() for page in doc)
            doc.close()
            return text.strip()
        elif fname.endswith(".docx"):
            doc = Document(io.BytesIO(file_bytes))
            return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        raise ValueError(f"Unsupported file type: {filename}. Use PDF or DOCX.")

    async def parse_structured(self, raw_text: str) -> dict:
        """Extract structured JSON using LLM merged with deterministic section parsing so no skills are lost."""
        det = _extract_deterministic_profile(raw_text)
        prompt = RESUME_EXTRACTION_PROMPT.format(resume_text=raw_text[:8000])
        llm_data: dict | None = None
        try:
            response = await llm.ainvoke(prompt)
            llm_data = _safe_parse_llm_json(response.content)
            if llm_data is None:
                logger.warning("LLM resume parse returned invalid/truncated JSON. Using deterministic extraction.")
        except Exception as e:
            logger.warning(f"LLM resume parse failed: {e}. Using deterministic extraction.")

        if not llm_data:
            return det

        # Merge LLM skills with deterministic skills (deterministic first preserves exact resume ordering)
        raw_llm_skills = llm_data.get("skills") or []
        if isinstance(raw_llm_skills, dict):
            flat_llm = [s for vals in raw_llm_skills.values() for s in (vals if isinstance(vals, list) else [vals])]
        elif isinstance(raw_llm_skills, str):
            flat_llm = _split_skill_items(raw_llm_skills)
        elif isinstance(raw_llm_skills, list):
            flat_llm = [str(s) for s in raw_llm_skills]
        else:
            flat_llm = []

        merged_skills = _dedupe_skills(det["skills"] + flat_llm)

        return {
            "full_name": llm_data.get("full_name") or det["full_name"],
            "email": llm_data.get("email") or det["email"],
            "phone": llm_data.get("phone") or det["phone"],
            "location": llm_data.get("location") or det["location"],
            "summary": llm_data.get("summary") or det["summary"],
            "skills": merged_skills,
            "experience": llm_data.get("experience") or det["experience"],
            "education": llm_data.get("education") or det["education"],
            "certifications": llm_data.get("certifications") or det["certifications"],
            "languages": llm_data.get("languages") or [],
            "total_experience_years": llm_data.get("total_experience_years"),
        }

    def chunk_resume(self, raw_text: str, parsed_data: dict = None) -> list[dict]:
        """
        Split resume into semantically meaningful chunks with type labels.
        Returns: [{"text": "...", "chunk_type": "skills|experience|education|general"}]
        """
        chunks = []

        # If we have structured data, create dedicated chunks per section
        if parsed_data:
            if parsed_data.get("skills"):
                skills_text = "Skills: " + ", ".join(parsed_data["skills"])
                chunks.append({"text": skills_text, "chunk_type": "skills"})

            for exp in parsed_data.get("experience", []):
                exp_text = f"{exp.get('title', '')} at {exp.get('company', '')} ({exp.get('duration', '')}): " + \
                           " ".join(exp.get("highlights", []))
                if exp_text.strip():
                    chunks.append({"text": exp_text, "chunk_type": "experience"})

            for edu in parsed_data.get("education", []):
                edu_text = f"{edu.get('degree', '')} from {edu.get('institution', '')} ({edu.get('year', '')})"
                chunks.append({"text": edu_text, "chunk_type": "education"})

        # Also chunk raw text for semantic coverage
        raw_chunks = self.text_splitter.split_text(raw_text)
        for chunk in raw_chunks:
            chunks.append({"text": chunk, "chunk_type": "general"})

        return chunks


resume_parser = ResumeParser()
