export interface PromptVariation {
  prompt: string;
  negative_prompt: string;
  style: {
    type: string;
    aesthetic: string;
    mood: string;
  };
  color_description: Record<string, string>;
  composition: {
    layout: string;
    canvas: string;
  };
  critical_rules: string[];
}

export interface PromptOutput {
  [key: string]: PromptVariation;
}

export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  output: PromptOutput;
  createdAt: number;
}
