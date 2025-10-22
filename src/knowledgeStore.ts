import { KnowledgeEntry } from './types';
import { ChromaClient, Collection } from "chromadb";
import { chunkContent } from './utils/contentChunker';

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
   * Chunks content based on format for better semantic search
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

    // Chunk the answer content based on format
    const chunks = chunkContent(entry.answer, entry.format);

    // If we have multiple chunks, store each separately for better semantic search
    if (chunks.length > 1) {
      const chunkIds: string[] = [];
      const documents: string[] = [];
      const metadatas: any[] = [];

      chunks.forEach((chunk, index) => {
        const chunkId = `${id}-chunk-${index}`;
        chunkIds.push(chunkId);

        // Create searchable document by combining question with chunk content
        documents.push(`${entry.question} ${chunk.content}`);

        metadatas.push({
          parentId: id,
          category: entry.category,
          question: entry.question,
          answer: entry.answer,
          format: entry.format,
          tags: JSON.stringify(entry.tags),
          chunkIndex: chunk.metadata.chunkIndex,
          totalChunks: chunk.metadata.totalChunks,
          chunkHeading: chunk.metadata.heading || '',
          chunkLevel: chunk.metadata.level || 0,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        });
      });

      // Add all chunks to ChromaDB
      await collection.add({
        ids: chunkIds,
        documents,
        metadatas,
      });
    } else {
      // Single document, store as before
      const document = `${entry.question} ${entry.answer}`;

      await collection.add({
        ids: [id],
        documents: [document],
        metadatas: [{
          parentId: id,
          category: entry.category,
          question: entry.question,
          answer: entry.answer,
          format: entry.format,
          tags: JSON.stringify(entry.tags),
          chunkIndex: 0,
          totalChunks: 1,
          chunkHeading: '',
          chunkLevel: 0,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        }],
      });
    }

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

    // Delete old chunks
    await this.deleteKnowledge(id);

    // Re-add with new chunking
    return await this.addKnowledge({
      category: updated.category,
      question: updated.question,
      answer: updated.answer,
      format: updated.format,
      tags: updated.tags,
    });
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
   * Delete knowledge entry and all its chunks
   */
  async deleteKnowledge(id: string): Promise<boolean> {
    const collection = await this.ensureInitialized();

    try {
      // Delete main entry and all chunks (chunks have ids like: id-chunk-0, id-chunk-1, etc.)
      const allResults = await collection.get();
      const idsToDelete = allResults.ids.filter(entryId =>
        entryId === id || entryId.startsWith(`${id}-chunk-`)
      );

      if (idsToDelete.length > 0) {
        await collection.delete({
          ids: idsToDelete,
        });
      }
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
    // If this is a chunk, use the parentId
    const actualId = (metadata.parentId as string) || id;

    return {
      id: actualId,
      category: metadata.category as 'technical' | 'product',
      question: metadata.question as string,
      answer: metadata.answer as string,
      format: metadata.format as 'markdown' | 'text' | 'html' | 'json' | 'code',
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
