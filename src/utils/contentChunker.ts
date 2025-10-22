/**
 * Content chunking utilities for different knowledge formats
 */

export interface ContentChunk {
  content: string;
  metadata: {
    chunkIndex: number;
    totalChunks: number;
    heading?: string;
    level?: number;
  };
}

/**
 * Chunk markdown content by headers and sections
 * Splits content at headers (# ## ### etc.) to create logical chunks
 */
export function chunkMarkdown(content: string, maxChunkSize: number = 2000): ContentChunk[] {
  const chunks: ContentChunk[] = [];

  // Split content by markdown headers (# ## ### etc.)
  const lines = content.split('\n');
  let currentChunk = '';
  let currentHeading: string | undefined;
  let currentLevel: number | undefined;
  const tempChunks: Array<{ content: string; heading?: string; level?: number }> = [];

  for (const line of lines) {
    // Check if line is a markdown header
    const headerMatch = line.match(/^(#{1,6})\s+(.+)$/);

    if (headerMatch) {
      // Save current chunk if it exists
      if (currentChunk.trim()) {
        tempChunks.push({
          content: currentChunk.trim(),
          heading: currentHeading,
          level: currentLevel,
        });
      }

      // Start new chunk
      currentHeading = headerMatch[2];
      currentLevel = headerMatch[1].length;
      currentChunk = line + '\n';
    } else {
      currentChunk += line + '\n';

      // If chunk exceeds max size, split it
      if (currentChunk.length > maxChunkSize) {
        tempChunks.push({
          content: currentChunk.trim(),
          heading: currentHeading,
          level: currentLevel,
        });
        currentChunk = '';
        currentHeading = undefined;
        currentLevel = undefined;
      }
    }
  }

  // Add final chunk
  if (currentChunk.trim()) {
    tempChunks.push({
      content: currentChunk.trim(),
      heading: currentHeading,
      level: currentLevel,
    });
  }

  // Convert to ContentChunk format
  const totalChunks = tempChunks.length;
  tempChunks.forEach((chunk, index) => {
    chunks.push({
      content: chunk.content,
      metadata: {
        chunkIndex: index,
        totalChunks,
        heading: chunk.heading,
        level: chunk.level,
      },
    });
  });

  return chunks.length > 0 ? chunks : [{
    content,
    metadata: {
      chunkIndex: 0,
      totalChunks: 1,
    },
  }];
}

/**
 * Chunk plain text content
 * TODO: Implement intelligent text chunking based on paragraphs, sentences, and context
 * For now, returns content as-is
 */
export function chunkText(content: string, maxChunkSize: number = 2000): ContentChunk[] {
  // TODO: Implement paragraph-based chunking
  // TODO: Respect sentence boundaries
  // TODO: Consider semantic context for splitting

  return [{
    content,
    metadata: {
      chunkIndex: 0,
      totalChunks: 1,
    },
  }];
}

/**
 * Chunk HTML content
 * TODO: Implement HTML-aware chunking that respects DOM structure
 * For now, returns content as-is
 */
export function chunkHtml(content: string, maxChunkSize: number = 2000): ContentChunk[] {
  // TODO: Parse HTML and chunk by semantic elements (sections, articles, divs)
  // TODO: Preserve HTML structure in chunks
  // TODO: Extract text while maintaining context

  return [{
    content,
    metadata: {
      chunkIndex: 0,
      totalChunks: 1,
    },
  }];
}

/**
 * Chunk JSON content
 * TODO: Implement JSON-aware chunking that respects object/array structure
 * For now, returns content as-is
 */
export function chunkJson(content: string, maxChunkSize: number = 2000): ContentChunk[] {
  // TODO: Parse JSON and chunk by top-level objects or array elements
  // TODO: Maintain valid JSON structure in each chunk
  // TODO: Consider nesting levels for intelligent splitting

  return [{
    content,
    metadata: {
      chunkIndex: 0,
      totalChunks: 1,
    },
  }];
}

/**
 * Chunk code content
 * TODO: Implement code-aware chunking that respects language syntax
 * For now, returns content as-is
 */
export function chunkCode(content: string, maxChunkSize: number = 2000): ContentChunk[] {
  // TODO: Parse code and chunk by functions, classes, or logical blocks
  // TODO: Respect language syntax (detect language from context)
  // TODO: Maintain indentation and structure
  // TODO: Include necessary imports/context in each chunk

  return [{
    content,
    metadata: {
      chunkIndex: 0,
      totalChunks: 1,
    },
  }];
}

/**
 * Main chunking function that routes to appropriate chunker based on format
 */
export function chunkContent(
  content: string,
  format: 'markdown' | 'text' | 'html' | 'json' | 'code',
  maxChunkSize: number = 2000
): ContentChunk[] {
  switch (format) {
    case 'markdown':
      return chunkMarkdown(content, maxChunkSize);
    case 'text':
      return chunkText(content, maxChunkSize);
    case 'html':
      return chunkHtml(content, maxChunkSize);
    case 'json':
      return chunkJson(content, maxChunkSize);
    case 'code':
      return chunkCode(content, maxChunkSize);
    default:
      // Default to text chunking
      return chunkText(content, maxChunkSize);
  }
}
