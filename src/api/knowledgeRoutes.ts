import { Router, Request, Response } from 'express';
import { knowledgeStore } from '../knowledgeStore';
import { KnowledgeEntry } from '../types';

const router = Router();

/**
 * GET /api/knowledge
 * Get all knowledge entries
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const entries = await knowledgeStore.getAllKnowledge();
    res.json({
      success: true,
      count: entries.length,
      data: entries,
    });
  } catch (error) {
    console.error('Error fetching knowledge:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch knowledge entries' });
  }
});

/**
 * GET /api/knowledge/:id
 * Get a specific knowledge entry by ID
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    if (!id) {
      return res.status(400).json({ success: false, error: 'ID parameter is required' });
    }
    const entry = await knowledgeStore.getKnowledge(id);
    if (!entry) {
      return res.status(404).json({ success: false, error: 'Knowledge entry not found' });
    }
    res.json({ success: true, data: entry });
  } catch (error) {
    console.error('Error fetching knowledge:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch knowledge entry' });
  }
});

/**
 * GET /api/knowledge/category/:category
 * Get knowledge entries by category
 */
router.get('/category/:category', async (req: Request, res: Response) => {
  try {
    const category = req.params.category as 'technical' | 'product';
    if (category !== 'technical' && category !== 'product') {
      return res.status(400).json({ success: false, error: 'Invalid category. Must be "technical" or "product"' });
    }

    const entries = await knowledgeStore.getKnowledgeByCategory(category);
    res.json({
      success: true,
      count: entries.length,
      data: entries,
    });
  } catch (error) {
    console.error('Error fetching knowledge by category:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch knowledge entries' });
  }
});

/**
 * POST /api/knowledge
 * Create a new knowledge entry
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { category, question, answer, format, tags } = req.body;

    if (!category || !question || !answer || !format) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: category, question, answer, format',
      });
    }

    if (category !== 'technical' && category !== 'product') {
      return res.status(400).json({
        success: false,
        error: 'Invalid category. Must be "technical" or "product"',
      });
    }

    const validFormats = ['markdown', 'text', 'html', 'json', 'code'];
    if (!validFormats.includes(format)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid format. Must be one of: markdown, text, html, json, code',
      });
    }

    const entry = await knowledgeStore.addKnowledge({
      category,
      question,
      answer,
      format,
      tags: tags || [],
    });

    res.status(201).json({
      success: true,
      data: entry,
    });
  } catch (error) {
    console.error('Error creating knowledge:', error);
    res.status(500).json({ success: false, error: 'Failed to create knowledge entry' });
  }
});

/**
 * PUT /api/knowledge/:id
 * Update an existing knowledge entry
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    if (!id) {
      return res.status(400).json({ success: false, error: 'ID parameter is required' });
    }

    const { category, question, answer, format, tags } = req.body;

    const updates: Partial<Omit<KnowledgeEntry, 'id' | 'createdAt' | 'updatedAt'>> = {};
    if (category !== undefined) {
      if (category !== 'technical' && category !== 'product') {
        return res.status(400).json({
          success: false,
          error: 'Invalid category. Must be "technical" or "product"',
        });
      }
      updates.category = category;
    }
    if (question !== undefined) updates.question = question;
    if (answer !== undefined) updates.answer = answer;
    if (format !== undefined) {
      const validFormats = ['markdown', 'text', 'html', 'json', 'code'];
      if (!validFormats.includes(format)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid format. Must be one of: markdown, text, html, json, code',
        });
      }
      updates.format = format;
    }
    if (tags !== undefined) updates.tags = tags;

    const entry = await knowledgeStore.updateKnowledge(id, updates);
    if (!entry) {
      return res.status(404).json({ success: false, error: 'Knowledge entry not found' });
    }

    res.json({
      success: true,
      data: entry,
    });
  } catch (error) {
    console.error('Error updating knowledge:', error);
    res.status(500).json({ success: false, error: 'Failed to update knowledge entry' });
  }
});

/**
 * DELETE /api/knowledge/:id
 * Delete a knowledge entry
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id;
    if (!id) {
      return res.status(400).json({ success: false, error: 'ID parameter is required' });
    }
    const deleted = await knowledgeStore.deleteKnowledge(id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Knowledge entry not found' });
    }

    res.json({
      success: true,
      message: 'Knowledge entry deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting knowledge:', error);
    res.status(500).json({ success: false, error: 'Failed to delete knowledge entry' });
  }
});

/**
 * POST /api/knowledge/search/tags
 * Search knowledge by tags
 */
router.post('/search/tags', async (req: Request, res: Response) => {
  try {
    const { tags } = req.body;

    if (!tags || !Array.isArray(tags)) {
      return res.status(400).json({
        success: false,
        error: 'Missing or invalid tags array',
      });
    }

    const entries = await knowledgeStore.searchByTags(tags);
    res.json({
      success: true,
      count: entries.length,
      data: entries,
    });
  } catch (error) {
    console.error('Error searching knowledge:', error);
    res.status(500).json({ success: false, error: 'Failed to search knowledge entries' });
  }
});

/**
 * POST /api/knowledge/search/semantic
 * Semantic search using vector similarity
 */
router.post('/search/semantic', async (req: Request, res: Response) => {
  try {
    const { query, limit } = req.body;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Query string is required',
      });
    }

    const entries = await knowledgeStore.semanticSearch(query, limit || 5);
    res.json({
      success: true,
      count: entries.length,
      data: entries,
    });
  } catch (error) {
    console.error('Error performing semantic search:', error);
    res.status(500).json({ success: false, error: 'Failed to perform semantic search' });
  }
});

export default router;
