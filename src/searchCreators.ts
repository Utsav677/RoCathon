import * as dotenv from 'dotenv';
dotenv.config();

import { Pool } from 'pg';
import OpenAI from 'openai';
import type { BrandProfile, RankedCreator, Industry } from './types';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function embedQuery(query: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    input: query,
    model: 'text-embedding-3-small',
  });
  return response.data[0].embedding;
}

function computeBrandBonus(
  creatorTags: Industry[],
  creatorGender: string,
  creatorAgeRanges: string[],
  brand: BrandProfile
): number {
  // Industry overlap: fraction of creator tags that match brand industries
  const industryOverlap =
    creatorTags.filter((tag) => brand.industries.includes(tag)).length /
    Math.max(creatorTags.length, 1);

  // Gender match
  const genderMatch = creatorGender === brand.target_audience.gender ? 1 : 0;

  // Age range overlap
  const sharedAges = creatorAgeRanges.filter((age) =>
    brand.target_audience.age_ranges.includes(age)
  ).length;
  const ageOverlap = sharedAges / Math.max(brand.target_audience.age_ranges.length, 1);

  return 0.5 * industryOverlap + 0.25 * genderMatch + 0.25 * ageOverlap;
}

export async function searchCreators(
  query: string,
  brandProfile: BrandProfile
): Promise<RankedCreator[]> {
  const queryEmbedding = await embedQuery(query);

  // Fetch top 50 candidates by cosine similarity
  const { rows } = await pool.query(
    `SELECT *,
            1 - (embedding <=> $1::vector) AS semantic_score
     FROM creators
     ORDER BY embedding <=> $1::vector
     LIMIT 50`,
    [JSON.stringify(queryEmbedding)]
  );

  // Hybrid scoring and re-ranking
  const ranked: RankedCreator[] = rows.map((row) => {
    const semanticScore: number = parseFloat(row.semantic_score);
    const projectedScore: number = row.projected_score;
    const normProjected = (projectedScore - 60) / 40; // maps 60–100 to 0–1

    const brandBonus = computeBrandBonus(
      row.content_style_tags as Industry[],
      row.major_gender,
      row.age_ranges || [],
      brandProfile
    );

    const finalScore =
      0.45 * semanticScore + 0.40 * normProjected + 0.15 * brandBonus;

    return {
      username: row.username,
      bio: row.bio,
      content_style_tags: row.content_style_tags,
      projected_score: projectedScore,
      metrics: {
        follower_count: row.follower_count,
        total_gmv_30d: row.total_gmv_30d,
        avg_views_30d: row.avg_views_30d,
        engagement_rate: row.engagement_rate,
        gpm: row.gpm,
        demographics: {
          major_gender: row.major_gender,
          gender_pct: row.gender_pct,
          age_ranges: row.age_ranges || [],
        },
      },
      scores: {
        semantic_score: parseFloat(semanticScore.toFixed(4)),
        projected_score: projectedScore,
        final_score: parseFloat(finalScore.toFixed(4)),
      },
    };
  });

  ranked.sort((a, b) => b.scores.final_score - a.scores.final_score);

  return ranked.slice(0, 10);
}
