const uploadAvatar = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      message: 'No file uploaded. Send an image in the "avatar" field.'
    });
  }

  return res.status(200).json({
    message: 'File received in memory',
    file: {
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeInBytes: req.file.size
    }
  });
};

module.exports = { uploadAvatar };
