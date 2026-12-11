import click
from flask.cli import with_appcontext
from .extensions import db
from .seed import seed_demo


def register_cli(app):
    @app.cli.command("init-db")
    @with_appcontext
    def init_db():
        """Create database tables (for a fresh local setup)."""
        db.create_all()
        click.echo("Database tables created.")

    @app.cli.command("seed-demo")
    @with_appcontext
    def seed():
        """Create fictional demo users and records; never overwrites existing data."""
        result = seed_demo()
        click.echo(result["message"])
