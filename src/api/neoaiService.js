import { supabase } from './supabaseClient';
import { getSystemConfig } from './adminService';

/**
 * 1. Mock OSS double-signature upload.
 * In a real scenario, this would request an STS token from our backend and directly PUT to Aliyun OSS.
 */
export const uploadToSecureOSS = async (file) => {
  // Simulate network delay for upload
  await new Promise((resolve) => setTimeout(resolve, 1500));
  
  // Return a mock secure OSS URL
  const mockId = Math.random().toString(36).substring(7);
  return `https://neoai-secure-internal-oss.aliyuncs.com/characters/raw_${mockId}.jpg`;
};

/**
 * 2. Mock AI Feature Extraction.
 * This proxy call fetches the unified global Neodomain account from our system configs,
 * uses it to authenticate, and extracts semantic textual identity features from the uploaded image.
 */
export const extractIdentityFeatures = async (photoUrl) => {
  // Try to load the global Neodomain proxy configuration to act on behalf of the user
  const account = await getSystemConfig('neodomain_account');
  if (!account || !account.email) {
    throw new Error('MISSING_GLOBAL_PROXY_ACCOUNT');
  }

  console.log(`[NeoAI] Proxying request to extract features using master account: ${account.email}`);

  // Simulate AI extraction processing time (~3 seconds)
  await new Promise((resolve) => setTimeout(resolve, 3000));

  // [TODO] Actual fetch payload to dev.neodomain.cn should be placed here
  
  // Mock extracted features returned by the AI
  return [
    "clear facial contour",
    "gentle deep eyes",
    "slightly high nose bridge",
    "natural light skin tone",
    "short dark hair"
  ];
};

/**
 * 3. Save purely semantic character definition to database.
 */
export const saveCharacterToDB = async (payload) => {
  const { user_id, photo_url, identity_features } = payload;

  const { data, error } = await supabase
    .from('characters')
    .insert([
      {
        user_id,
        photo_url,
        identity_features,
        status: 'success'
      }
    ])
    .select()
    .single();

  if (error) {
    console.error('Error saving character to DB:', error);
    throw error;
  }

  return data;
};
