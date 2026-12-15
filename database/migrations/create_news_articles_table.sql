-- Migration: Create news_articles table for Berita & Informasi feature

CREATE TABLE IF NOT EXISTS news_articles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(255) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    summary TEXT,
    content TEXT NOT NULL,
    category VARCHAR(50) NOT NULL DEFAULT 'Berita Lapangan'
        CHECK (category IN ('Berita Lapangan', 'Peringatan Dini', 'Edukasi', 'Rilis Media')),
    cover_image_url VARCHAR(512),
    station_id UUID REFERENCES monitoring_stations(id) ON DELETE SET NULL,
    source_name VARCHAR(255),
    source_url VARCHAR(1024),
    status VARCHAR(20) NOT NULL DEFAULT 'published'
        CHECK (status IN ('draft', 'published')),
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    published_at TIMESTAMPTZ,
    author_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_news_slug ON news_articles (slug);
CREATE INDEX IF NOT EXISTS idx_news_status_published ON news_articles (status, is_pinned DESC, published_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_category ON news_articles (category);
CREATE INDEX IF NOT EXISTS idx_news_station ON news_articles (station_id);

DROP TRIGGER IF EXISTS trg_news_articles_updated_at ON news_articles;
CREATE TRIGGER trg_news_articles_updated_at
    BEFORE UPDATE ON news_articles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
