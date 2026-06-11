export type Platform = 'Adobe Stock' | 'Shutterstock' | '123RF' | 'Vecteezy' | 'Depositphotos' | 'Miri Canvas' | 'Freepik';

export interface AssetMetadata {
  title: string;
  description: string;
  keywords: string[];
  category: string;
  adobeCategoryId?: string;
  shutterstockCategory1: string;
  shutterstockCategory2: string;
  isIllustration: boolean;
  isEditorial: boolean;
  isMature: boolean;
}

export interface Asset {
  id: string;
  file: File;
  previewUrl: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  metadata?: AssetMetadata;
  error?: string;
}

export const ADOBE_CATEGORIES = [
  { id: '1', name: 'Animals' },
  { id: '2', name: 'Buildings and Architecture' },
  { id: '3', name: 'Business' },
  { id: '4', name: 'Drinks' },
  { id: '5', name: 'The Environment' },
  { id: '6', name: 'States of Mind' },
  { id: '7', name: 'Food' },
  { id: '8', name: 'Graphic Resources' },
  { id: '9', name: 'Hobbies and Leisure' },
  { id: '10', name: 'Industry' },
  { id: '11', name: 'Landscapes' },
  { id: '12', name: 'Lifestyle' },
  { id: '13', name: 'People' },
  { id: '14', name: 'Plants and Flowers' },
  { id: '15', name: 'Culture and Religion' },
  { id: '16', name: 'Science' },
  { id: '17', name: 'Social Issues' },
  { id: '18', name: 'Sports' },
  { id: '19', name: 'Technology' },
  { id: '20', name: 'Transport' },
  { id: '21', name: 'Travel' },
];

export const SHUTTERSTOCK_CATEGORIES = [
  'Abstract', 'Animals/Wildlife', 'The Arts', 'Backgrounds/Textures', 'Beauty/Fashion',
  'Buildings/Landmarks', 'Business/Finance', 'Celebrities', 'Education', 'Food and Drink',
  'Healthcare/Medical', 'Holidays', 'Industrial', 'Interiors', 'Miscellaneous',
  'Nature', 'Objects', 'Parks/Outdoor', 'People', 'Religion', 'Science',
  'Signs/Symbols', 'Sports/Recreation', 'Technology', 'Transportation', 'Vectors', 'Vintage'
];
