import { KnowledgeEntry } from './types';
import { ChromaClient, Collection } from "chromadb";

/**
 * ChromaDB-backed knowledge store for Arnold's technical and product knowledge
 * Uses vector embeddings for semantic search
 */
export class KnowledgeStore {
  private client: ChromaClient;
  private collection: Collection | null = null;
  private initialized = false;
  private readonly COLLECTION_NAME = 'arnold_knowledge';

  constructor() {
    this.client = new ChromaClient();
  }

  /**
   * Initialize ChromaDB collection
   * Must be called before using the store
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      // Try to get existing collection, or create if it doesn't exist
      this.collection = await this.client.getOrCreateCollection({
        name: this.COLLECTION_NAME,
        metadata: { description: 'Arnold knowledge base with semantic search' },
      });
      this.initialized = true;
      console.log('✅ ChromaDB knowledge store initialized');
    } catch (error) {
      console.error('❌ Failed to initialize ChromaDB:', error);
      throw new Error('Failed to initialize knowledge store');
    }
  }

  /**
   * Ensure collection is initialized
   */
  private async ensureInitialized(): Promise<Collection> {
    if (!this.initialized || !this.collection) {
      await this.initialize();
    }
    if (!this.collection) {
      throw new Error('Collection not initialized');
    }
    return this.collection;
  }

  /**
   * Add a new knowledge entry with vector embedding
   */
  async addKnowledge(entry: Omit<KnowledgeEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<KnowledgeEntry> {
    const collection = await this.ensureInitialized();

    const id = this.generateId();
    const now = new Date();

    const knowledgeEntry: KnowledgeEntry = {
      id,
      ...entry,
      createdAt: now,
      updatedAt: now,
    };

    // Create searchable document by combining question and answer
    const document = `${entry.question} ${entry.answer}`;

    // Add to ChromaDB with automatic embedding
    await collection.add({
      ids: [id],
      documents: [document],
      metadatas: [{
        category: entry.category,
        question: entry.question,
        answer: entry.answer,
        tags: JSON.stringify(entry.tags),
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      }],
    });

    return knowledgeEntry;
  }

  /**
   * Update an existing knowledge entry
   */
  async updateKnowledge(id: string, updates: Partial<Omit<KnowledgeEntry, 'id' | 'createdAt' | 'updatedAt'>>): Promise<KnowledgeEntry | null> {
    const collection = await this.ensureInitialized();

    // Get existing entry
    const existing = await this.getKnowledge(id);
    if (!existing) return null;

    const now = new Date();
    const updated: KnowledgeEntry = {
      ...existing,
      ...updates,
      updatedAt: now,
    };

    // Create updated document
    const document = `${updated.question} ${updated.answer}`;

    // Update in ChromaDB
    await collection.update({
      ids: [id],
      documents: [document],
      metadatas: [{
        category: updated.category,
        question: updated.question,
        answer: updated.answer,
        tags: JSON.stringify(updated.tags),
        createdAt: existing.createdAt.toISOString(),
        updatedAt: now.toISOString(),
      }],
    });

    return updated;
  }

  /**
   * Get knowledge entry by ID
   */
  async getKnowledge(id: string): Promise<KnowledgeEntry | null> {
    const collection = await this.ensureInitialized();

    try {
      const result = await collection.get({
        ids: [id],
      });

      if (!result.ids.length || !result.metadatas[0]) {
        return null;
      }

      return this.metadataToKnowledgeEntry(id, result.metadatas[0]);
    } catch (error) {
      console.error('Error getting knowledge:', error);
      return null;
    }
  }

  /**
   * Get all knowledge entries
   */
  async getAllKnowledge(): Promise<KnowledgeEntry[]> {
    const collection = await this.ensureInitialized();

    try {
      const result = await collection.get();

      return result.ids.map((id, index) => {
        const metadata = result.metadatas[index];
        if (!metadata) {
          throw new Error(`Missing metadata for entry ${id}`);
        }
        return this.metadataToKnowledgeEntry(id, metadata);
      });
    } catch (error) {
      console.error('Error getting all knowledge:', error);
      return [];
    }
  }

  /**
   * Search knowledge by category
   */
  async getKnowledgeByCategory(category: 'technical' | 'product'): Promise<KnowledgeEntry[]> {
    const collection = await this.ensureInitialized();

    try {
      const result = await collection.get({
        where: { category },
      });

      return result.ids.map((id, index) => {
        const metadata = result.metadatas[index];
        if (!metadata) {
          throw new Error(`Missing metadata for entry ${id}`);
        }
        return this.metadataToKnowledgeEntry(id, metadata);
      });
    } catch (error) {
      console.error('Error getting knowledge by category:', error);
      return [];
    }
  }

  /**
   * Search knowledge by tags
   */
  async searchByTags(tags: string[]): Promise<KnowledgeEntry[]> {
    const allEntries = await this.getAllKnowledge();
    return allEntries.filter(entry =>
      tags.some(tag => entry.tags.includes(tag))
    );
  }

  /**
   * Semantic search using vector similarity
   * This is the main advantage of using ChromaDB!
   */
  async semanticSearch(query: string, limit: number = 5): Promise<KnowledgeEntry[]> {
    const collection = await this.ensureInitialized();

    try {
      const result = await collection.query({
        queryTexts: [query],
        nResults: limit,
      });

      if (!result.ids[0]) {
        return [];
      }

      return result.ids[0].map((id, index) => {
        const metadata = result.metadatas[0]?.[index];
        if (!metadata) {
          throw new Error(`Missing metadata for entry ${id}`);
        }
        return this.metadataToKnowledgeEntry(id, metadata);
      });
    } catch (error) {
      console.error('Error performing semantic search:', error);
      return [];
    }
  }

  /**
   * Delete knowledge entry
   */
  async deleteKnowledge(id: string): Promise<boolean> {
    const collection = await this.ensureInitialized();

    try {
      await collection.delete({
        ids: [id],
      });
      return true;
    } catch (error) {
      console.error('Error deleting knowledge:', error);
      return false;
    }
  }

  /**
   * Get formatted knowledge context for Claude using semantic search
   * Now retrieves most relevant knowledge based on the query
   */
  async getFormattedKnowledge(query?: string, limit: number = 10): Promise<string> {
    let entries: KnowledgeEntry[];

    if (query) {
      // Use semantic search if query is provided
      entries = await this.semanticSearch(query, limit);
    } else {
      // Get all entries if no query
      entries = await this.getAllKnowledge();
    }

    if (entries.length === 0) {
      return 'No knowledge entries available yet.';
    }

    const technical = entries.filter(e => e.category === 'technical');
    const product = entries.filter(e => e.category === 'product');

    let formatted = '';

    if (technical.length > 0) {
      formatted += '## Technical Knowledge\n\n';
      technical.forEach(entry => {
        formatted += `### ${entry.question}\n${entry.answer}\n\n`;
      });
    }

    if (product.length > 0) {
      formatted += '## Product Knowledge\n\n';
      product.forEach(entry => {
        formatted += `### ${entry.question}\n${entry.answer}\n\n`;
      });
    }

    return formatted;
  }

  /**
   * Convert ChromaDB metadata to KnowledgeEntry
   */
  private metadataToKnowledgeEntry(id: string, metadata: Record<string, unknown>): KnowledgeEntry {
    return {
      id,
      category: metadata.category as 'technical' | 'product',
      question: metadata.question as string,
      answer: metadata.answer as string,
      tags: JSON.parse(metadata.tags as string) as string[],
      createdAt: new Date(metadata.createdAt as string),
      updatedAt: new Date(metadata.updatedAt as string),
    };
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }
}

// Singleton instance
export const knowledgeStore = new KnowledgeStore();
