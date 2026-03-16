import * as dotenv from 'dotenv';
dotenv.config();

import * as fs from 'fs';
import * as path from 'path';
import { searchCreators } from '../src/searchCreators';
import type { BrandProfile } from '../src/types';

const brandSmartHome: BrandProfile = {
  id: 'brand_smart_home',
  industries: ['Home', 'Phones & Electronics'],
  target_audience: { gender: 'FEMALE', age_ranges: ['25-34', '35-44'] },
  gmv: 500000,
};

const brandOutdoorGear: BrandProfile = {
  id: 'brand_outdoor_gear',
  industries: ['Sports & Outdoors', 'Tools & Hardware'],
  target_audience: { gender: 'MALE', age_ranges: ['25-34', '35-44'] },
  gmv: 300000,
};

const brandBabyWellness: BrandProfile = {
  id: 'brand_baby_wellness',
  industries: ['Baby & Maternity', 'Health'],
  target_audience: { gender: 'FEMALE', age_ranges: ['25-34', '35-44'] },
  gmv: 200000,
};

interface DemoQuery {
  query: string;
  brand: BrandProfile;
}

const demos: DemoQuery[] = [
  { query: 'Affordable home decor for small apartments', brand: brandSmartHome },
  { query: 'Rugged outdoor gear for extreme adventures', brand: brandOutdoorGear },
  { query: 'Gentle baby products and new parent tips', brand: brandBabyWellness },
];

async function main() {
  for (const demo of demos) {
    console.log(`\n${'='.repeat(70)}`);
    console.log(`Query: "${demo.query}"`);
    console.log(`Brand: ${demo.brand.id}`);
    console.log('='.repeat(70));

    const results = await searchCreators(demo.query, demo.brand);

    results.forEach((r, i) => {
      console.log(
        `${i + 1}. @${r.username} | final: ${r.scores.final_score} | semantic: ${r.scores.semantic_score} | projected: ${r.scores.projected_score}`
      );
      console.log(`   "${r.bio}"`);
    });

    // Save the required deliverable
    if (demo.brand.id === 'brand_smart_home') {
      const outputDir = path.join(__dirname, '..', 'output');
      if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);
      const outputPath = path.join(outputDir, 'smart_home_results.json');
      fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
      console.log(`\nSaved to ${outputPath}`);
    }
  }

  process.exit(0);
}

main().catch((err) => {
  console.error('Demo failed:', err);
  process.exit(1);
});
