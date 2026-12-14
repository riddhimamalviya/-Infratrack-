const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');
const env = require('../config/env');

const uploadEvidenceImage = async (file, baseUrl = '') => {
  if (!file) {
    throw new Error('No file provided for upload');
  }

  if (isCloudinaryConfigured()) {
    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: env.cloudinary.folder,
          resource_type: 'image',
        },
        (error, res) => {
          if (error) return reject(error);
          return resolve(res);
        }
      );
      uploadStream.end(file.buffer);
    });

    return {
      imageUrl: result.secure_url,
      cloudinaryPublicId: result.public_id,
      storageProvider: 'cloudinary',
      fileMimeType: file.mimetype,
      fileSizeBytes: file.size,
    };
  }

  const uploadsDir = path.resolve(__dirname, '../uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const ext = path.extname(file.originalname || '') || '.jpg';
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const filePath = path.join(uploadsDir, safeName);
  fs.writeFileSync(filePath, file.buffer);

  return {
    imageUrl: `${baseUrl}/uploads/${safeName}`,
    cloudinaryPublicId: '',
    storageProvider: 'local',
    fileMimeType: file.mimetype,
    fileSizeBytes: file.size,
  };
};

module.exports = { uploadEvidenceImage, isCloudinaryConfigured };
