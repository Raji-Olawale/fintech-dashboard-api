const { spawn } = require('child_process');
const { Readable } = require('stream');
const fileType = require('file-type');
const cloudinary = require('../config/cloudinary');
const User = require('../models/User');
const { deleteCloudinaryAsset } = require('../utils/cloudinaryCleanup');

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_DURATION_SECONDS = 60;
const allowedMimeTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
const formatsByMimeType = {
  'video/mp4': ['mp4'],
  'video/webm': ['webm'],
  'video/quicktime': ['mov', 'qt']
};
const ffprobe = require('ffprobe-static');

const uploadVideoBuffer = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'fintech-dashboard/verification-videos',
        resource_type: 'video',
        type: 'authenticated'
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }
        return resolve(result);
      }
    );

    stream.on('error', reject);
    Readable.from([buffer]).pipe(stream);
  });

const getVideoDuration = (buffer) =>
  new Promise((resolve, reject) => {
    const probe = spawn(ffprobe.path, [
      '-v',
      'error',
      '-show_entries',
      'format=duration:stream=duration',
      '-of',
      'json',
      'pipe:0'
    ]);
    let output = '';
    let settled = false;

    const fail = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    };
    const timeout = setTimeout(() => {
      probe.kill();
      const error = new Error('Could not inspect video duration');
      error.statusCode = 400;
      fail(error);
    }, 10000);

    probe.stdout.on('data', (chunk) => {
      output += chunk.toString();
      if (output.length > 1024 * 1024) {
        const error = new Error('Could not inspect video duration');
        error.statusCode = 400;
        probe.kill();
        fail(error);
      }
    });
    probe.once('error', (cause) => {
      const error = new Error('Video inspection is unavailable');
      error.statusCode = 503;
      error.cause = cause;
      fail(error);
    });
    probe.stdin.once('error', (cause) => {
      const error = new Error(
        cause.code === 'EPIPE' ? 'The uploaded file is not a valid video' : 'Could not inspect video duration'
      );
      error.statusCode = cause.code === 'EPIPE' ? 400 : 503;
      fail(error);
    });
    probe.once('close', (code) => {
      if (settled) return;
      if (code !== 0) {
        const error = new Error('The uploaded file is not a valid video');
        error.statusCode = 400;
        return fail(error);
      }

      try {
        const metadata = JSON.parse(output);
        const streamDuration = metadata.streams?.find((stream) => stream.duration)?.duration;
        const duration = Number(metadata.format?.duration || streamDuration);
        if (!Number.isFinite(duration) || duration <= 0) {
          const error = new Error('Could not determine video duration');
          error.statusCode = 400;
          return fail(error);
        }

        settled = true;
        clearTimeout(timeout);
        return resolve(duration);
      } catch {
        const error = new Error('Could not inspect video duration');
        error.statusCode = 400;
        return fail(error);
      }
    });

    probe.stdin.end(buffer);
  });

const uploadVerificationVideo = async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ message: 'No video uploaded. Send a video in the "video" field.' });
  }
  if (!req.user?._id) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  const status = req.user.verificationVideo?.status || 'not_submitted';
  if (!['not_submitted', 'rejected'].includes(status)) {
    return res.status(409).json({
      message: 'A new verification video can only be submitted when the current status is not submitted or rejected.',
      verificationStatus: status
    });
  }
  if (!file.buffer || !Number.isInteger(file.size) || file.size < 1 || file.size > MAX_FILE_SIZE) {
    return res.status(400).json({ message: 'Video must be no larger than 25 MB.' });
  }
  if (!allowedMimeTypes.includes(file.mimetype)) {
    return res.status(400).json({ message: 'Only MP4, WebM and MOV videos are allowed' });
  }

  let detectedType;
  let duration;
  try {
    detectedType = await fileType.fromBuffer(file.buffer);
    if (!detectedType || detectedType.mime !== file.mimetype) {
      return res.status(400).json({ message: 'Video content does not match the submitted file type.' });
    }

    duration = await getVideoDuration(file.buffer);
  } catch (error) {
    if (error.statusCode === 400 || error.statusCode === 503) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Could not validate verification video:', error);
    return res.status(500).json({ message: 'Could not validate verification video' });
  }

  if (duration > MAX_DURATION_SECONDS) {
    return res.status(400).json({ message: 'Verification videos must be 60 seconds or shorter.' });
  }

  const { cloud_name, api_key, api_secret } = cloudinary.config();
  if (!cloud_name || !api_key || !api_secret) {
    return res.status(503).json({ message: 'Verification video uploads are not configured' });
  }

  const previousPublicId = req.user.verificationVideo?.publicId;
  let uploadedAsset;
  try {
    uploadedAsset = await uploadVideoBuffer(file.buffer);
    if (
      !uploadedAsset ||
      typeof uploadedAsset.public_id !== 'string' ||
      !uploadedAsset.public_id ||
      (uploadedAsset.resource_type && uploadedAsset.resource_type !== 'video') ||
      (uploadedAsset.type && uploadedAsset.type !== 'authenticated') ||
      (uploadedAsset.format &&
        !formatsByMimeType[file.mimetype].includes(uploadedAsset.format.toLowerCase()))
    ) {
      throw new Error('Cloudinary returned incomplete verification video metadata');
    }

    const cloudinaryDuration = uploadedAsset.duration === undefined
      ? undefined
      : Number(uploadedAsset.duration);
    if (
      cloudinaryDuration !== undefined &&
      (!Number.isFinite(cloudinaryDuration) ||
        cloudinaryDuration <= 0 ||
        cloudinaryDuration > MAX_DURATION_SECONDS)
    ) {
      const error = new Error('Verification videos must be 60 seconds or shorter.');
      error.statusCode = 400;
      throw error;
    }

    const verificationVideo = {
      publicId: uploadedAsset.public_id,
      resourceType: 'video',
      deliveryType: 'authenticated',
      format: uploadedAsset.format || detectedType.ext,
      fileSize: Number.isFinite(uploadedAsset.bytes) ? uploadedAsset.bytes : file.size,
      duration,
      status: 'pending_review',
      uploadedAt: new Date()
    };
    const user = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        $or: [
          { 'verificationVideo.status': { $in: ['not_submitted', 'rejected'] } },
          { 'verificationVideo.status': { $exists: false } }
        ]
      },
      { $set: { verificationVideo } },
      { new: true, runValidators: true }
    );

    if (!user) {
      await deleteCloudinaryAsset(uploadedAsset.public_id, {
        resourceType: 'video',
        deliveryType: 'authenticated'
      });
      return res.status(409).json({
        message: 'Verification status changed. Refresh your dashboard and try again.',
        verificationStatus: req.user.verificationVideo?.status || 'not_submitted'
      });
    }
  } catch (error) {
    if (uploadedAsset?.public_id) {
      await deleteCloudinaryAsset(uploadedAsset.public_id, {
        resourceType: 'video',
        deliveryType: 'authenticated'
      });
    }
    if (error.statusCode === 400) {
      return res.status(400).json({ message: error.message });
    }
    console.error('Could not save verification video:', error);
    return res.status(500).json({ message: 'Could not save verification video' });
  }

  if (previousPublicId && previousPublicId !== uploadedAsset.public_id) {
    await deleteCloudinaryAsset(previousPublicId, {
      resourceType: 'video',
      deliveryType: 'authenticated'
    });
  }

  return res.status(201).json({
    message: 'Verification video submitted successfully',
    verificationStatus: 'pending_review'
  });
};

module.exports = { uploadVerificationVideo };
