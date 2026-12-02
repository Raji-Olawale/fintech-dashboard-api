const multer = require('multer');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, callback) => {
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimeTypes.includes(file.mimetype)) {
      const error = new Error('Only JPEG, PNG and WebP images are allowed');
      error.statusCode = 400;
      return callback(error);
    }

    return callback(null, true);
  }
});

const createSingleUpload = (fieldName) => (req, res, next) => {
  upload.single(fieldName)(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'File is too large. Maximum size is 2 MB.'
        : error.message;
      return res.status(400).json({ message });
    }

    return next(error);
  });
};

module.exports = {
  uploadAvatar: createSingleUpload('avatar'),
  uploadProfile: createSingleUpload('profile')
};
