import * as dotenv from 'dotenv';
dotenv.config();

import * as fs from 'fs';
import * as path from 'path';
import { Pool } from 'pg';
import OpenAI from 'openai';
import type { Creator } from '../src/types';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const BATCH_SIZE = 50;

function buildEmbeddingText(creator: Creator): string {
  return `${creator.bio} Categories: ${creator.content_style_tags.join(', ')}`;
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  const response = await openai.embeddings.create({
    input: texts,
    model: 'text-embedding-3-small',
  });
  return response.data.map((d) => d.embedding);
}

async function main() {
  const creatorsPath = path.join(__dirname, '..', 'creators.json');
  const creators: Creator[] = JSON.parse(fs.readFileSync(creatorsPath, 'utf-8'));
  console.log(`Loaded ${creators.length} creators`);

  // Clear existing data
  await pool.query('TRUNCATE creators');
  console.log('Truncated creators table');

  // Embed in batches
  const allEmbeddings: number[][] = [];
  for (let i = 0; i < creators.length; i += BATCH_SIZE) {
    const batch = creators.slice(i, i + BATCH_SIZE);
    const texts = batch.map(buildEmbeddingText);
    console.log(`Embedding batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(creators.length / BATCH_SIZE)}...`);
    const embeddings = await embedBatch(texts);
    allEmbeddings.push(...embeddings);
  }

  console.log(`Generated ${allEmbeddings.length} embeddings`);

  // Insert into DB
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < creators.length; i++) {
      const c = creators[i];
      const m = c.metrics;
      const d = m.demographics;
      await client.query(
        `INSERT INTO creators (
          username, bio, content_style_tags, projected_score,
          follower_count, total_gmv_30d, avg_views_30d, engagement_rate, gpm,
          major_gender, gender_pct, age_ranges, embedding
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::vector)`,
        [
          c.username,
          c.bio,
          c.content_style_tags,
          c.projected_score,
          m.follower_count,
          m.total_gmv_30d,
          m.avg_views_30d,
          m.engagement_rate,
          m.gpm,
          d.major_gender,
          d.gender_pct,
          d.age_ranges,
          JSON.stringify(allEmbeddings[i]),
        ]
      );
    }
    await client.query('COMMIT');
    console.log(`Inserted ${creators.length} creators into DB`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  await pool.end();
  console.log('Done!');
}

main().catch((err) => {
  console.error('Ingest failed:', err);
  process.exit(1);
});
