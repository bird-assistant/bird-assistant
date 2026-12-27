from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from bird_business.account_backup import router as backup_router
from bird_business.admin import router as admin_router
from bird_business.admin_session import AdminSessions
from bird_business.android_accounts import AuthLimiter
from bird_business.android_accounts import install as install_native_accounts
from bird_business.android_accounts import router as native_auth_router
from bird_business.android_link import CommunityAuth
from bird_business.android_link import install as install_android_link
from bird_business.android_link import router as android_router
from bird_business.android_map import MapBudget
from bird_business.android_map import public_router as public_map_router
from bird_business.android_map import router as android_map_router
from bird_business.android_recognition import Recognition
from bird_business.android_recognition import router as recognition_router
from bird_business.api import router
from bird_business.bird_finder import router as bird_finder_router
from bird_business.book_web import install_headers as install_book_web_headers
from bird_business.book_web import router as book_web_router
from bird_business.books import router as books_router
from bird_business.chat_push import ChatPush, configured
from bird_business.checkins import router as checkins_router
from bird_business.community import router as community_router
from bird_business.community_store import CommunityStore
from bird_business.config import BusinessSettings, get_settings
from bird_business.db import ObservationStore
from bird_business.encounters import router as encounters_router
from bird_business.finder_cache import FinderResults
from bird_business.finder_places import FinderPlaces
from bird_business.finder_places import router as finder_places_router
from bird_business.guide_api import router as guide_router
from bird_business.journal_assist import install as install_journal_assist
from bird_business.journal_assist import router as journal_assist_router
from bird_business.journal_movies import MovieEngine
from bird_business.journal_movies import router as movies_router
from bird_business.journal_sync import router as sync_router
from bird_business.media_studio import router as media_studio_router
from bird_business.metrics import BusinessMetrics
from bird_business.note_answers import install as install_note_answers
from bird_business.note_answers import router as note_answers_router
from bird_business.place_labels import PlaceLabels
from bird_business.place_labels import router as place_labels_router
from bird_business.post_clips import router as clips_router
from bird_business.privacy import router as privacy_router
from bird_business.profile_covers import router as profile_cover_router
from bird_business.public_books import router as public_books_router
from bird_business.realtime import RealtimeHub
from bird_business.realtime import router as realtime_router
from bird_business.social import router as social_router
from bird_business.social_groups import router as groups_router
from bird_business.transcription import install as install_transcription
from bird_business.transcription import router as transcription_router
from bird_business.trip import router as trip_router
from bird_business.writing import install as install_writing
from bird_business.writing import router as writing_router
from bird_common.app_factory import build_service_app
from bird_common.mobile_auth import router as mobile_router

LOGGER = logging.getLogger(__name__)


def create_app(settings: BusinessSettings | None = None, *, store: ObservationStore | None = None) -> FastAPI:
    resolved = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        metrics = BusinessMetrics()
        observations = store or ObservationStore(resolved)
        metrics.stored.set(observations.count())
        app.state.settings = resolved
        app.state.android_map_budget = MapBudget()
        app.state.recognition = Recognition()
        app.state.native_auth_limiter = AuthLimiter()
        app.state.realtime = RealtimeHub()
        app.state.place_labels = PlaceLabels(resolved)
        app.state.finder_places = FinderPlaces(resolved)
        app.state.finder_results = FinderResults()
        install_writing(app)
        install_journal_assist(app)
        install_note_answers(app)
        install_transcription(app)
        app.state.admin_sessions = AdminSessions(resolved.admin_password_sha256)
        app.state.store = observations
        app.state.metrics = metrics
        app.state.community = CommunityStore(resolved.database_path, resolved.catalog_path)
        app.state.journal_movies = MovieEngine(resolved, app.state.community)
        if resolved.android_link:
            install_android_link(app.state.community)
        if resolved.android_native_auth or resolved.android_link:
            install_native_accounts(app.state.community)
        app.state.auth = CommunityAuth(
            resolved,
            (
                "/api/v1/observations",
                "/api/v1/community",
                "/api/v1/map",
                "/api/v1/species",
                "/api/v2/observations",
                "/api/v1/journal",
            ),
        )
        LOGGER.info("business service ready", extra={"detail": f"database={observations.path}"})
        reminders = ChatPush(resolved, app.state.community) if configured(resolved) else None
        if reminders:
            reminders.thread.start()
        try:
            yield
        finally:
            if reminders:
                reminders.stopping.set()
                reminders.thread.join()
            LOGGER.info("stopping business service")
            app.state.journal_movies.close()
            observations.close()
            app.state.community.db.close()

    service = build_service_app(
        settings=resolved,
        router=router,
        lifespan=lifespan,
        title="Bird Assistant Business API",
        version=resolved.service_version,
        description=(
            "Private field observations, sanitized photos, moderated community publications, "
            "map records, species references and member conversations."
        ),
    )
    service.include_router(mobile_router)
    service.include_router(native_auth_router)
    service.include_router(android_router)
    service.include_router(android_map_router)
    service.include_router(public_map_router)
    service.include_router(recognition_router)
    service.include_router(realtime_router)
    service.include_router(privacy_router)
    service.include_router(admin_router)
    service.include_router(community_router)
    service.include_router(clips_router)
    service.include_router(movies_router)
    service.include_router(books_router)
    service.include_router(sync_router)
    service.include_router(backup_router)
    service.include_router(media_studio_router)
    service.include_router(encounters_router)
    service.include_router(book_web_router)
    install_book_web_headers(service)
    service.include_router(public_books_router)
    service.include_router(guide_router)
    service.include_router(trip_router)
    service.include_router(bird_finder_router)
    service.include_router(place_labels_router)
    service.include_router(finder_places_router)
    service.include_router(social_router)
    service.include_router(profile_cover_router)
    service.include_router(checkins_router)
    service.include_router(groups_router)
    service.include_router(writing_router)
    service.include_router(journal_assist_router)
    service.include_router(note_answers_router)
    service.include_router(transcription_router)
    return service


app = create_app()
