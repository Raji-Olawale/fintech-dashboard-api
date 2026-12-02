const { Readable } = require('stream');
const cloudinary = require('../config/cloudinary');
const User = require('../models/User');
const { deleteCloudinaryAsset } = require('../utils/cloudinaryCleanup');

const uploadBuffer = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'fintech-dashboard/profile-images', resource_type: 'image' },
      (error, result) => {
        if (error) {
          return reject(error);
        }
        if (!result || !result.secure_url) {
          return reject(new Error('Cloudinary did not return a secure image URL'));
        }
        return resolve(result);
      }
    );

    Readable.from([buffer]).pipe(stream);
  });

const uploadProfileImage = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'No profile image uploaded' });
  }

  const { cloud_name, api_key, api_secret } = cloudinary.config();
  if (!cloud_name || !api_key || !api_secret) {
    return res.status(503).json({ message: 'Profile image uploads are not configured' });
  }

  let uploadedAsset;
  let user;
  try {
    uploadedAsset = await uploadBuffer(req.file.buffer);
    if (!uploadedAsset.public_id) {
      throw new Error('Cloudinary did not return an image public ID');
    }

    const previousPublicId = req.user.profileImagePublicId;
    user = await User.findByIdAndUpdate(
      req.user._id,
      {
        profileImage: uploadedAsset.secure_url,
        profileImagePublicId: uploadedAsset.public_id
      },
      { new: true, runValidators: true }
    );

    if (!user) {
      await deleteCloudinaryAsset(uploadedAsset.public_id);
      return res.status(404).json({ message: 'User not found' });
    }

    if (previousPublicId && previousPublicId !== uploadedAsset.public_id) {
      await deleteCloudinaryAsset(previousPublicId);
    }

    return res.status(200).json({
      message: 'Profile image uploaded successfully',
      profileImage: user.profileImage
    });
  } catch (error) {
    if (uploadedAsset?.public_id && !user) {
      await deleteCloudinaryAsset(uploadedAsset.public_id);
    }
    console.error('Could not upload profile image:', error);
    return res.status(500).json({ message: 'Could not upload profile image' });
  }
};

module.exports = { uploadProfileImage };
