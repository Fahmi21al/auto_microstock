/**
 * Shared prompt templates used across all AI providers.
 * Centralizing these ensures consistent behavior regardless of which provider is active.
 */

import { ADOBE_CATEGORIES, SHUTTERSTOCK_CATEGORIES } from '@/types/metadata';

/**
 * Builds the prompt for the Prompt Architect feature (BATCH — legacy).
 * This prompt forces the AI to faithfully reproduce the EXACT visual DNA of the source image.
 */
export function buildPromptArchitectText(count: number): string {
  return `
    Analyze the provided image and reverse-engineer it into ${count} super-structured, detailed prompt architectures for image generation (Whisk/Flow style).
    
    CRITICAL: All ${count} architectures must share the same "DNA" (core theme, style, and mood) but MUST have distinct variations in specific details, compositions, or elements to avoid content similarity.
    
    ⚠️ ABSOLUTE TEXT-FREE RULE — THIS IS NON-NEGOTIABLE:
    The generated images must be 100% TEXT-FREE. This means:
    - The "prompt" field MUST end with: "The image contains absolutely no text, no words, no letters, no numbers, no labels, no captions, no paragraphs, no watermarks, no signatures, no typography of any kind."
    - The "prompt" field must NEVER instruct the image generator to write, render, display, or include any text, words, dates, titles, labels, headings, paragraphs, lorem ipsum, metadata, descriptions, or any form of written language on the image.
    - The "negative_prompt" field MUST ALWAYS include: "text, words, letters, numbers, typography, labels, captions, titles, headings, paragraphs, sentences, lorem ipsum, watermarks, signatures, written content, printed text, handwritten text, metadata overlay, negative prompt text, mood text, style labels, description text, any readable characters"
    - The "critical_rules" array MUST ALWAYS include: "ZERO TEXT: The image must contain absolutely no text, letters, words, numbers, labels, captions, paragraphs, lorem ipsum, watermarks, signatures, or any form of typography anywhere in the image. This is the highest priority rule."
    
    ANY architecture that includes instructions to render text on the image is INVALID and REJECTED.
    
    For each architecture, provide:
    - id: A unique descriptive technical ID (e.g., "prompt_variation_01_...").
    - prompt: A long, descriptive, technical prompt describing every VISUAL detail (shapes, colors, objects, layout, lighting, textures, patterns, composition). Must ONLY describe visual elements. Must END with the text-free declaration. NEVER include instructions to render text or words in the image.
    - negative_prompt: A comprehensive exclusion list. MUST start with text-related exclusions (text, words, letters, numbers, typography, labels, captions, paragraphs, lorem ipsum, watermarks, signatures, metadata). Then add style-specific exclusions (e.g., blurry, low quality, etc.).
    - style: { type, aesthetic, mood }
    - color_description: { element_name: color_detail }
    - composition: { layout, canvas }
    - critical_rules: [list of strict rules — MUST include the ZERO TEXT rule as the first item]

    Be extremely detailed and technical. Ensure each variation is unique while maintaining the core aesthetic of the source image.
    Focus on VISUAL descriptions only — describe what you SEE (objects, colors, shapes, arrangements, lighting, textures) not what you READ.
  `;
}

/**
 * Builds the prompt for the Prompt Architect feature (SINGLE VARIATION).
 * Generates ONE variation at a time, supporting style overrides and zero-text mode.
 * Used for sequential processing: one API call per variation.
 */
export function buildSinglePromptArchitectText(
  index: number,
  customStyle: string = '',
  zeroText: boolean = true,
): string {
  const styleInstructions = customStyle
    ? `\n    MANDATORY STYLE OVERRIDE: The generated prompt MUST strictly follow the "${customStyle}" aesthetic. Every visual element, texture, lighting, and composition should reflect the "${customStyle}" style.`
    : '';

  const zeroTextInstructions = zeroText
    ? `
    ⚠️ ABSOLUTE TEXT-FREE RULE — THIS IS NON-NEGOTIABLE:
    - The "prompt" field MUST end with: "The image contains absolutely no text, no words, no letters, no numbers, no labels, no captions, no paragraphs, no watermarks, no signatures, no typography of any kind."
    - The "prompt" field must NEVER instruct the image generator to write, render, display, or include any text, words, dates, titles, labels, headings, paragraphs, lorem ipsum, metadata, descriptions, or any form of written language on the image.
    - The "negative_prompt" field MUST ALWAYS include: "text, words, letters, numbers, typography, labels, captions, titles, headings, paragraphs, sentences, lorem ipsum, watermarks, signatures, written content, printed text, handwritten text, metadata overlay"
    - The "critical_rules" array MUST include: "ZERO TEXT: The image must contain absolutely no text, letters, words, numbers, labels, captions, paragraphs, lorem ipsum, watermarks, signatures, or any form of typography anywhere in the image."
    - Focus ONLY on objects, shapes, textures, colors, and visual elements. NO TEXT, LETTERS, OR CHARACTERS.`
    : '';

  return `
    Analyze the provided image and reverse-engineer it into ONE unique, super-structured prompt architecture (Variation #${index + 1}).
    ${styleInstructions}
    ${zeroTextInstructions}

    CRITICAL: This variation MUST be distinct from a standard interpretation. Focus on a unique aspect, angle, lighting, or detail while maintaining the core "DNA" of the source image.
    
    Provide a concise but highly detailed technical description (max 1000 characters for the prompt field).
    
    Return ONLY a valid JSON object with the following structure:
    - id: string (a unique descriptive technical ID, e.g., "variation_${String(index + 1).padStart(2, '0')}_cinematic_wide")
    - prompt: string (detailed visual description)
    - negative_prompt: string (comprehensive exclusions)
    - style: { type: string, aesthetic: string, mood: string }
    - color_description: { element_name: color_detail }
    - composition: { layout: string, canvas: string }
    - critical_rules: string[] (strict rules to follow)
    
    Be extremely detailed and technical. Focus on VISUAL descriptions only — describe what you SEE (objects, colors, shapes, arrangements, lighting, textures) not what you READ.
  `;
}

/**
 * Builds the prompt for metadata generation.
 * Used by all 4 providers for microstock asset metadata.
 */
export function buildMetadataPrompt(
  filename: string,
  isVector: boolean,
  hasImage: boolean,
  autoCategory: boolean,
  existingTitles: string[],
  batchIndex?: number,
): string {
  // Only send the last 30 titles to avoid prompt bloat
  const recentTitles = existingTitles.slice(-30);

  return `You are a microstock metadata expert. Analyze this ${isVector ? 'vector asset' : 'image'} and create UNIQUE, SEO-friendly metadata.

FILE: "${filename}" ${batchIndex !== undefined ? `(Item #${batchIndex + 1} in batch)` : ''}

TITLE RULES:
- Must be SEO-optimized, commercial, and highly searchable.
- Must mention SPECIFIC visual elements unique to THIS image (colors, positions, objects, arrangements, textures, patterns).
- Do NOT use generic phrases. Focus on what makes THIS specific image different from similar ones.
- Only alphanumeric characters (A-Z, 0-9) and spaces allowed. No special characters.
- No length limit — be as descriptive as needed.
- MUST BE 100% UNIQUE — never duplicate or closely resemble any previously used title.

DESCRIPTION RULES:
- A unique, descriptive sentence telling a story about THIS specific image.
- Must be different from the title. Written in complete sentences with correct grammar.

KEYWORD RULES:
- A single string of exactly 40-50 comma-separated keywords.
- STRICTLY SINGLE WORDS ONLY. No phrases. (e.g., "blue, sky" NOT "blue sky").

ACCURACY:
- ONLY describe elements that are VISIBLY present in the image.
- Do NOT hallucinate objects that are not clearly shown.
${hasImage && isVector ? `- ⚠️ CRITICAL — VECTOR FILE ANALYSIS:
  This preview is extracted from a low-resolution embedded thumbnail of a vector file.
  Before generating metadata, you MUST carefully analyze:
  1. Count the distinct objects/icons visible in the image.
  2. Identify each object by its ACTUAL shape — do NOT guess. For example: a container with a handle and spout is a watering can NOT a glass; a round shape with claws is a crab NOT a spider; items with soles and straps are flip-flops or sandals NOT bows.
  3. Note the specific colors used for each object.
  4. Describe the arrangement (grid, scattered, single, grouped).
  Your title and description MUST accurately reflect what the objects ACTUALLY are, not what they vaguely resemble at low resolution.` : ''}
${hasImage ? '- I have provided the image. Look closely at the unique details, positions, and arrangements.' : `- I cannot provide a preview for "${filename}". Generate metadata based on the filename and common stock photo trends.`}

${recentTitles.length > 0 ? `
⚠️ UNIQUENESS REQUIREMENT — CRITICAL:
The following ${recentTitles.length} titles have ALREADY been used in this batch. Your title MUST be COMPLETELY DIFFERENT.
Do NOT reuse these titles or create minor variations of them:
${recentTitles.map((t, i) => `${i + 1}. "${t}"`).join('\n')}

To create a unique title, focus on: different visual elements, different arrangements, different color descriptions, different angles, or different focal points in the image. Each file is a distinct asset and must have a distinct title.
` : ''}

${autoCategory ? `
CATEGORIES:
- adobeCategoryId: Select the most appropriate numeric ID from: ${ADOBE_CATEGORIES.map(c => `${c.id}: ${c.name}`).join(', ')}
- shutterstockCategory1: Primary category from: ${SHUTTERSTOCK_CATEGORIES.join(', ')}
- shutterstockCategory2: Secondary category from the same list.
` : ''}

- isIllustration: Boolean. True if vector/illustration, false if photo.

FORBIDDEN: Subjective words (brilliant, amazing, stunning) and generic media types (photo, video, vector, graphic, illustration) in title, description, and keywords.

Respond ONLY with valid JSON: {"title": "...", "description": "...", "keywords": "word1, word2, ..."${autoCategory ? ', "adobeCategoryId": "...", "shutterstockCategory1": "...", "shutterstockCategory2": "..."' : ''}, "isIllustration": boolean}`;
}
