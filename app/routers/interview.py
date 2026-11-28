from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone
import logging
from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.models.interview_session import InterviewSession
from app.models.resume import Resume
from app.services.question_generator import question_generator
from app.services.voice_engine import voice_engine
from app.models.question import Question
import uuid

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/interview", tags=["Interview"])


class CreateSessionRequest(BaseModel):
    resume_id: Optional[str] = None
    job_role: str
    job_description: Optional[str] = ""
    total_questions: Optional[int] = 5
    interview_mode: Optional[str] = "technical"  # "technical" | "hr"
    difficulty_level: Optional[str] = "medium"   # "easy" | "medium" | "hard" | "mixed"


class FollowupRequest(BaseModel):
    question_id: str          # the original question that scored low
    overall_score: float      # score that triggered the follow-up
    accuracy_score: float = 5.0
    clarity_score: float = 5.0
    depth_score: float = 5.0
    relevance_score: float = 5.0
    candidate_answer: str = ""   # transcript of the original answer
    interview_mode: Optional[str] = "technical"


@router.post("/sessions")
async def create_session(
    payload: CreateSessionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create an interview session and pre-generate all questions."""
    try:
        # Verify resume belongs to user (or default to user's latest uploaded resume)
        resume = None
        if payload.resume_id:
            resume_result = await db.execute(
                select(Resume).where(Resume.id == payload.resume_id, Resume.user_id == current_user.id)
            )
            resume = resume_result.scalar_one_or_none()
            if not resume:
                raise HTTPException(404, "Resume not found")
        else:
            latest_res = await db.execute(
                select(Resume)
                .where(Resume.user_id == current_user.id)
                .order_by(Resume.uploaded_at.desc())
                .limit(1)
            )
            resume = latest_res.scalar_one_or_none()

        # Create session
        session = InterviewSession(
            user_id=current_user.id,
            resume_id=payload.resume_id,
            job_role=payload.job_role,
            job_description=payload.job_description,
            total_questions=payload.total_questions,
            status="pending",
        )
        db.add(session)
        await db.flush()  # get session.id before generating questions

        # Normalize interview mode ("technical" or "hr") and difficulty level
        mode = (payload.interview_mode or "technical").strip().lower()
        if mode not in ("technical", "hr"):
            mode = "technical"
        diff = (payload.difficulty_level or "medium").strip().lower()
        if diff not in ("easy", "medium", "hard", "mixed"):
            diff = "medium"

        # Generate questions strictly grounded in the selected resume + interview mode + difficulty
        try:
            generated_questions = await question_generator.generate_session_questions(
                session_id=str(session.id),
                user_id=str(current_user.id),
                job_role=payload.job_role,
                job_description=payload.job_description or "",
                num_questions=payload.total_questions,
                interview_mode=mode,
                difficulty_level=diff,
                resume_data=resume.parsed_data if resume else None,
                resume_raw_text=resume.raw_text if resume else None,
            )
        except Exception as llm_err:
            logger.error(f"LLM question generation failed: {llm_err}", exc_info=True)
            raise HTTPException(
                status_code=503,
                detail=f"LLM question generation failed: {str(llm_err)}"
            )

        # Save questions (TTS audio skipped — generated on-demand)
        for i, q_data in enumerate(generated_questions):
            audio_key = None
            try:
                audio_key = await voice_engine.synthesize_speech(
                    text=q_data["question_text"],
                    session_id=str(session.id),
                    q_num=i + 1,
                )
            except Exception as e:
                logger.warning(f"TTS synthesis skipped for q{i+1}: {e}")

            question = Question(
                session_id=session.id,
                sequence_num=i + 1,
                question_text=q_data["question_text"],
                question_type=q_data.get("question_type", "general"),
                difficulty=q_data.get("difficulty", "medium"),
                target_skills=q_data.get("target_skills", []),
                source="rag_generated",
                audio_s3_key=audio_key,
            )
            db.add(question)

        await db.commit()
        await db.refresh(session)

        return {
            "session_id": str(session.id),
            "status": session.status,
            "job_role": session.job_role,
            "total_questions": session.total_questions,
            "interview_mode": mode,
            "difficulty_level": diff,
            "message": "Session created. Questions ready. Connect via WebSocket to start.",
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"create_session failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Session creation error: {str(e)}")


@router.post("/sessions/{session_id}/start")
async def start_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark session as active (called just before WebSocket connection)."""
    import uuid as _uuid
    # Explicit UUID cast to avoid string vs UUID type mismatch in asyncpg
    try:
        sid = _uuid.UUID(session_id)
    except ValueError:
        raise HTTPException(400, "Invalid session_id format")

    result = await db.execute(
        select(InterviewSession).where(
            InterviewSession.id == sid,
            InterviewSession.user_id == current_user.id,
        )
    )
    session = result.scalar_one_or_none()
    logger.info(f"start_session: sid={sid} user={current_user.id} found={session is not None}")
    if not session:
        raise HTTPException(404, "Session not found")
    if session.status != "pending":
        raise HTTPException(400, f"Session is already {session.status}")

    session.status = "active"
    session.started_at = datetime.now(timezone.utc)
    await db.commit()
    return {"session_id": session_id, "status": "active"}


@router.get("/sessions/{session_id}")
async def get_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession).where(
            InterviewSession.id == session_id,
            InterviewSession.user_id == current_user.id,
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(404, "Session not found")
    return session


@router.get("/sessions/{session_id}/questions")
async def get_session_questions(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Question)
        .where(Question.session_id == session_id)
        .order_by(Question.sequence_num)
    )
    return result.scalars().all()


@router.patch("/sessions/{session_id}/abort")
async def abort_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession).where(
            InterviewSession.id == session_id,
            InterviewSession.user_id == current_user.id,
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(404, "Session not found")

    session.status = "aborted"
    await db.commit()
    return {"message": "Session aborted"}


@router.post("/sessions/{session_id}/complete")
async def complete_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Mark a session as completed and trigger background scorecard generation.
    Called by the frontend after the last answer is submitted in REST mode.
    """
    result = await db.execute(
        select(InterviewSession).where(
            InterviewSession.id == session_id,
            InterviewSession.user_id == current_user.id,
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(404, "Session not found")

    if session.status == "completed":
        return {"session_id": session_id, "status": "completed", "message": "Already completed"}

    if session.status == "aborted":
        raise HTTPException(400, "Cannot complete an aborted session")

    session.status = "completed"
    session.completed_at = datetime.now(timezone.utc)
    await db.commit()

    # Trigger background scorecard PDF generation
    try:
        from app.tasks.pdf_tasks import generate_scorecard_task
        generate_scorecard_task.delay(session_id)
    except Exception as e:
        # Celery may not be running in dev — log and continue
        import logging
        logging.getLogger(__name__).warning(f"Celery task dispatch failed (scorecard will not be generated automatically): {e}")

    return {
        "session_id": session_id,
        "status": "completed",
        "message": "Session marked complete. Scorecard generation triggered.",
    }


# ── Adaptive Follow-up Question Generation ────────────────────────────────────
@router.post("/sessions/{session_id}/followup")
async def generate_followup(
    session_id: str,
    payload: FollowupRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Generate an adaptive follow-up question when a candidate's answer scores low.

    Called by the frontend after scoring if overall_score < threshold (default 6.0).
    Uses the FOLLOWUP_PROMPT to produce a targeted probe question that addresses
    the specific weak dimensions in the candidate's answer.
    """
    import uuid as _uuid

    # Verify session ownership
    result = await db.execute(
        select(InterviewSession).where(
            InterviewSession.id == _uuid.UUID(session_id),
            InterviewSession.user_id == current_user.id,
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(404, "Session not found")

    # Look up the original question text
    q_result = await db.execute(
        select(Question).where(Question.id == payload.question_id)
    )
    question = q_result.scalar_one_or_none()
    if not question:
        raise HTTPException(404, "Question not found")

    # Build score_data dict for the follow-up generator
    score_data = {
        "overall_score": payload.overall_score,
        "accuracy_score": payload.accuracy_score,
        "clarity_score": payload.clarity_score,
        "depth_score": payload.depth_score,
        "relevance_score": payload.relevance_score,
    }

    try:
        followup_text = await question_generator.generate_followup(
            original_question=question.question_text,
            candidate_answer=payload.candidate_answer or "(no transcript available)",
            score_data=score_data,
            job_role=session.job_role,
            interview_mode=payload.interview_mode or "technical",
        )
        logger.info(
            f"Follow-up generated for session {session_id} | "
            f"score={payload.overall_score} | q={question.id}"
        )
        return {
            "followup_text": followup_text,
            "triggered_by_score": payload.overall_score,
            "original_question_id": payload.question_id,
        }
    except Exception as e:
        logger.error(f"Follow-up generation failed: {e}")
        raise HTTPException(503, f"Follow-up generation failed: {str(e)}")
