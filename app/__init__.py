# app/__init__.py
from flask import Flask
from .config import Config

def create_app() -> Flask:
    app = Flask(__name__, static_folder="../static", template_folder="../templates")
    app.config.from_object(Config)

    # Blueprints
    from .blueprints.core import bp as core_bp
    from .blueprints.convert_sync import bp as convert_sync_bp
    from .blueprints.convert_async import bp as convert_async_bp
    from .blueprints.audio import bp as audio_bp

    app.register_blueprint(core_bp)
    app.register_blueprint(convert_sync_bp)
    app.register_blueprint(convert_async_bp)
    app.register_blueprint(audio_bp)

    return app
