from flask import Flask, jsonify
from sqlalchemy import text
import os
from .config import Config
from .extensions import db, migrate, jwt, cors


def create_app(config_object=Config):
    app = Flask(__name__)
    app.config.from_object(config_object)
    if not app.config.get("TESTING") and (not app.config.get("SECRET_KEY") or not app.config.get("JWT_SECRET_KEY")):
        raise RuntimeError("Set SECRET_KEY and JWT_SECRET_KEY in your .env before starting the server.")

    os.makedirs(app.instance_path, exist_ok=True)
    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"], "allow_headers": ["Content-Type", "Authorization"], "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]}})

    from . import models  # noqa: F401
    from .models import RevokedToken
    from .routes import api
    app.register_blueprint(api, url_prefix="/api")

    @jwt.token_in_blocklist_loader
    def token_is_revoked(_jwt_header, jwt_payload):
        return RevokedToken.query.filter_by(jti=jwt_payload.get("jti")).first() is not None

    @app.get("/health")
    def health():
        try:
            db.session.execute(text("SELECT 1"))
            return jsonify({"status": "ok", "service": "student-ews-api", "database": "connected"})
        except Exception:
            db.session.rollback()
            return jsonify({"status": "degraded", "database": "unavailable"}), 503

    @app.errorhandler(404)
    def not_found(_): return jsonify({"error": "Resource not found."}), 404

    @app.errorhandler(405)
    def method_not_allowed(_): return jsonify({"error": "Method not allowed."}), 405

    @app.errorhandler(413)
    def too_large(_): return jsonify({"error": "Request body is too large."}), 413

    @app.errorhandler(500)
    def server_error(_):
        db.session.rollback()
        return jsonify({"error": "An unexpected server error occurred."}), 500

    @jwt.unauthorized_loader
    def missing_token(_reason): return jsonify({"error": "Authentication required."}), 401

    @jwt.invalid_token_loader
    def invalid_token(_reason): return jsonify({"error": "Invalid authentication token."}), 401

    @jwt.expired_token_loader
    def expired_token(_header, _payload): return jsonify({"error": "Your session has expired. Please sign in again."}), 401

    return app
