/**
 * repositories/VideoRepository.js
 */

const { BaseRepository } = require('./BaseRepository');

class VideoRepository extends BaseRepository {
  constructor(db) {
    super(db, 'videos');
  }

  /**
   * Find video by YouTube video ID.
   * @param {string} youtubeVideoId
   * @returns {import('../interfaces').VideoRow|null}
   */
  findByYoutubeId(youtubeVideoId) {
    return this.get(
      `SELECT * FROM videos WHERE youtube_video_id = $youtube_video_id`,
      { youtube_video_id: youtubeVideoId }
    );
  }

  /**
   * All videos for a given channel, ordered by published_at descending.
   * @param {number} channelId
   * @param {{ limit?: number, offset?: number }} [opts]
   * @returns {import('../interfaces').VideoRow[]}
   */
  findByChannel(channelId, { limit = 1000, offset = 0 } = {}) {
    return this.all(
      `SELECT * FROM videos
       WHERE channel_id = $channel_id
       ORDER BY published_at DESC
       LIMIT $limit OFFSET $offset`,
      { channel_id: channelId, limit, offset }
    );
  }

  /**
   * Top N videos by view count for a channel.
   * @param {number} channelId
   * @param {number} [n]
   * @returns {import('../interfaces').VideoRow[]}
   */
  findTopByChannel(channelId, n = 10) {
    return this.all(
      `SELECT * FROM videos
       WHERE channel_id = $channel_id
       ORDER BY views DESC
       LIMIT $n`,
      { channel_id: channelId, n }
    );
  }

  /**
   * Create a new video record.
   * @param {import('../interfaces').VideoInput} input
   * @returns {import('../interfaces').VideoRow}
   */
  create(input) {
    const ts = this.now();
    const result = this.run(
      `INSERT INTO videos
         (youtube_video_id, channel_id, title, description, duration,
          published_at, views, likes, comments, thumbnail, transcript_status,
          created_at, updated_at)
       VALUES
         ($youtube_video_id, $channel_id, $title, $description, $duration,
          $published_at, $views, $likes, $comments, $thumbnail, $transcript_status,
          $created_at, $updated_at)`,
      {
        youtube_video_id:   input.youtube_video_id,
        channel_id:         input.channel_id,
        title:              input.title,
        description:        input.description ?? null,
        duration:           input.duration ?? null,
        published_at:       input.published_at,
        views:              input.views ?? 0,
        likes:              input.likes ?? 0,
        comments:           input.comments ?? 0,
        thumbnail:          input.thumbnail ?? null,
        transcript_status:  input.transcript_status ?? 'none',
        created_at:         ts,
        updated_at:         ts,
      }
    );
    return this.findById(Number(result.lastInsertRowid));
  }

  /**
   * Update view/like/comment stats for an existing video.
   * @param {number} id
   * @param {Partial<import('../interfaces').VideoInput>} input
   * @returns {import('../interfaces').VideoRow|null}
   */
  update(id, input) {
    const fields = [];
    const params = { id, updated_at: this.now() };

    const mutable = ['title','description','duration','views','likes','comments','thumbnail','transcript_status'];
    for (const key of mutable) {
      if (key in input) {
        fields.push(`${key} = $${key}`);
        params[key] = input[key];
      }
    }
    fields.push('updated_at = $updated_at');

    this.run(`UPDATE videos SET ${fields.join(', ')} WHERE id = $id`, params);
    return this.findById(id);
  }

  /**
   * Upsert video by youtube_video_id within a channel.
   * @param {import('../interfaces').VideoInput} input
   * @returns {{ video: import('../interfaces').VideoRow, created: boolean }}
   */
  upsert(input) {
    const existing = this.findByYoutubeId(input.youtube_video_id);
    if (existing) {
      const video = this.update(existing.id, input);
      return { video, created: false };
    }
    const video = this.create(input);
    return { video, created: true };
  }

  /**
   * Bulk upsert a list of videos for a channel.
   * Wraps everything in a single transaction.
   * @param {import('../interfaces').VideoInput[]} inputs
   * @returns {{ created: number, updated: number }}
   */
  bulkUpsert(inputs) {
    let created = 0, updated = 0;
    this.transaction(() => {
      for (const input of inputs) {
        const { created: wasCreated } = this.upsert(input);
        if (wasCreated) created++; else updated++;
      }
    });
    return { created, updated };
  }

  /**
   * Count videos for a channel.
   * @param {number} channelId
   * @returns {number}
   */
  countByChannel(channelId) {
    const row = this.get(
      `SELECT COUNT(*) AS n FROM videos WHERE channel_id = $channel_id`,
      { channel_id: channelId }
    );
    return row?.n ?? 0;
  }

  /**
   * Update transcript status for a single video.
   * @param {number} id
   * @param {'none'|'pending'|'done'|'error'} status
   */
  setTranscriptStatus(id, status) {
    this.run(
      `UPDATE videos SET transcript_status = $status, updated_at = $updated_at WHERE id = $id`,
      { id, status, updated_at: this.now() }
    );
  }
}

module.exports = { VideoRepository };
