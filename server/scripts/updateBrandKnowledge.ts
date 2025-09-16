/**
 * Script to update brand knowledge with real BOOOMERANGS data from VK and website
 */

import { BrandDataService } from '../services/BrandDataService.js';
import { storage } from '../storage.js';

export async function updateBooomerangsBrandKnowledge(): Promise<void> {
  console.log('🚀 Starting BOOOMERANGS brand knowledge update...');
  
  try {
    const brandDataService = new BrandDataService();
    
    // Clear existing test data
    console.log('🗑️ Clearing existing test brand knowledge...');
    const existingKnowledge = await storage.getAllBrandKnowledge(100);
    for (const existing of existingKnowledge) {
      if (existing.title.includes('Тестовая') || existing.sourceType === 'manual') {
        await storage.deleteBrandKnowledge(existing.id);
        console.log(`🗑️ Deleted test entry: ${existing.title}`);
      }
    }

    // Collect brand information for BOOOMERANGS
    console.log('🔍 Collecting BOOOMERANGS brand data from VK...');
    const knowledgeEntries = await brandDataService.collectAndCreateBrandKnowledge(
      'BOOOMERANGS', // VK group identifier
      // Website URL can be discovered from VK group info
    );

    if (knowledgeEntries.length === 0) {
      console.log('⚠️ No brand information could be collected');
      return;
    }

    // Save new brand knowledge entries
    const savedEntries = [];
    for (const entry of knowledgeEntries) {
      try {
        const savedEntry = await storage.createBrandKnowledge(entry);
        savedEntries.push(savedEntry);
        console.log(`✅ Saved brand knowledge: ${entry.title}`);
      } catch (error) {
        console.error(`❌ Error saving brand knowledge entry "${entry.title}":`, error);
      }
    }

    console.log(`🎉 BOOOMERANGS brand knowledge update completed: ${savedEntries.length} entries saved`);
    
    // Log the saved entries for review
    console.log('\n📋 Saved brand knowledge entries:');
    savedEntries.forEach((entry, index) => {
      console.log(`${index + 1}. ${entry.title} (${entry.category}/${entry.subCategory})`);
    });

  } catch (error) {
    console.error('❌ Error updating BOOOMERANGS brand knowledge:', error);
    throw error;
  }
}

// If run directly, execute the update
if (import.meta.url === `file://${process.argv[1]}`) {
  updateBooomerangsBrandKnowledge()
    .then(() => {
      console.log('✅ Brand knowledge update completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Brand knowledge update failed:', error);
      process.exit(1);
    });
}