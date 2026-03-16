# RoC Hackathon — Semantic Projected Score Engine

A hybrid creator search engine that combines semantic relevance with commercial viability to match brands with the right creators.

## Setup

### 1. Clone and install

```bash
git clone https://github.com/Utsav677/RoCathon.git
cd RoCathon
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in:
- `OPENAI_API_KEY` — your OpenAI API key
- `DATABASE_URL` — Supabase PostgreSQL connection string

### 3. Set up Supabase

1. Create a free project at [supabase.com](https://supabase.com)
2. Go to SQL Editor and run:

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS creators (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  bio TEXT,
  content_style_tags TEXT[],
  projected_score REAL,
  follower_count INTEGER,
  total_gmv_30d REAL,
  avg_views_30d REAL,
  engagement_rate REAL,
  gpm REAL,
  major_gender TEXT,
  gender_pct REAL,
  age_ranges TEXT[],
  embedding vector(1536)
);

CREATE INDEX IF NOT EXISTS creators_embedding_idx
ON creators USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 10);
```

3. Copy the connection string from **Settings > Database** into `DATABASE_URL` in `.env`

### 4. Ingest creators

Embeds all 200 creators using OpenAI `text-embedding-3-small` and stores them in the vector DB.

```bash
npm run ingest
```

### 5. Run demo

Runs 3 brand profile queries and outputs the top 10 ranked creators for each.

```bash
npm run demo
```

Results for the required deliverable query are saved to `output/smart_home_results.json`.

## How It Works

### Hybrid Scoring Formula

```
final_score = 0.45 * semantic_score + 0.40 * normalized_projected + 0.15 * brand_bonus
```

| Component | Weight | Description |
|-----------|--------|-------------|
| `semantic_score` | 45% | Cosine similarity between query embedding and creator embedding (0–1) |
| `normalized_projected` | 40% | RoC's projected_score mapped from 60–100 to 0–1 |
| `brand_bonus` | 15% | Brand-audience alignment: industry overlap, gender match, age range overlap |

### Search Flow

1. Embed the query using OpenAI `text-embedding-3-small`
2. Retrieve top 50 candidates by cosine similarity from pgvector
3. Re-rank using the hybrid formula incorporating projected_score and brand alignment
4. Return top 10 results with all scores exposed

### Brand Bonus Breakdown

```
brand_bonus = 0.50 * industry_overlap + 0.25 * gender_match + 0.25 * age_overlap
```

- **Industry overlap**: fraction of creator tags matching brand industries
- **Gender match**: 1 if creator audience gender matches brand target, else 0
- **Age overlap**: fraction of shared age ranges between creator and brand

## Project Structure

```
src/
  types.ts             — TypeScript interfaces (Creator, BrandProfile, RankedCreator)
  searchCreators.ts    — Hybrid search implementation
scripts/
  ingest.ts            — Embedding + DB ingestion pipeline
  demo.ts              — Demo runner with 3 brand profiles
output/
  smart_home_results.json — Top 10 results for required deliverable query
```
