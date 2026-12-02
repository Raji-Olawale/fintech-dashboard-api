const cloudinary = require('../config/cloudinary');

const deleteCloudinaryAsset = async (
  publicId,
  { resourceType = 'image', deliveryType = 'upload' } = {}
) => {
  if (typeof publicId !== 'string' || !publicId.trim()) {
    console.error('Could not delete Cloudinary asset: a public ID is required');
    return false;
  }

  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: deliveryType
    });
    if (!result || !['ok', 'not found'].includes(result.result)) {
      console.error(`Cloudinary cleanup did not complete for ${publicId}:`, result);
      return false;
    }

    return true;
  } catch (error) {
    console.error(`Cloudinary cleanup failed for ${publicId}:`, error);
    return false;
  }
};

module.exports = { deleteCloudinaryAsset };
