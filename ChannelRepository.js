/**
 * repositories/ChannelRepository.js
 */

const { BaseRepository } = require('./BaseRepository');

class ChannelRepository extends BaseRepository {
  constructor(db) {
    super(db, 'channels');
  }

  /**
   * Find channel by YouTube channel ID (e.g. 'UCxxxxxx').
   * @param {string} youtubeChannelId
   * @returns {import('../interfaces').ChannelRow|null}
   */
  findByYoutubeId(youtubeChannelId) {
    return this.get(
      `SELECT * FROM channels WHERE youtube_channel_id = $youtube_channel_id`,
      { youtube_channel_id: youtubeChannelId }
    );
  }

  /**
   * Find channel by handle (e.g. '@mrwhosetheboss').
   * @param {string} handle
   * @returns {import('../interfaces').ChannelRow|null}
   */
  findByHandle(handle) {
    return this.get(
      `SELECT * FROM channels WHERE handle = $handle`,
      { handle }
    );
  }

  /**
   * Return all channels ordered by title.
   * @returns {import('../interfaces').ChannelRow[]}
   */
  findAll() {
    return this.all(
      `SELECT * FROM channels ORDER BY title ASC`,
      {}
    );
  }

  /**
   * Create a new channel record.
   * @param {import('../interfaces').ChannelInput} input
   * @returns {import('../interfaces').ChannelRow}
   */
  create(input) {
    const ts = this.now();
    const result = this.run(
      `INSERT INTO channels
         (youtube_channel_id, handle, title, description, country, language,
          subscribers, videos_count, views, created_at, updated_at)
       VALUES
         ($youtube_channel_id, $handle, $title, $description, $country, $language,
          $subscribers, $videos_count, $views, $created_at, $updated_at)`,
      {
        youtube_channel_id: input.youtube_channel_id,
        handle:             input.handle ?? null,
        title:              input.title,
        description:        input.description ?? null,
        country:            input.country ?? null,
        language:           input.language ?? null,
        subscribers:        input.subscribers ?? 0,
        videos_count:       input.videos_count ?? 0,
        views:              input.views ?? 0,
        created_at:         ts,
        updated_at:         ts,
      }
    );
    return this.findById(Number(result.lastInsertRowid));
  }

  /**
   * Update mutable channel fields (stats that change over time).
   * @param {number} id
   * @param {Partial<import('../interfaces').ChannelInput>} input
   * @returns {import('../interfaces').ChannelRow|null}
   */
  update(id, input) {
    const fields = [];
    const params = { id, updated_at: this.now() };

    const mutable = ['handle','title','description','country','language','subscribers','videos_count','views'];
    for (const key of mutable) {
      if (key in input) {
        fields.push(`${key} = $${key}`);
        params[key] = input[key];
      }
    }
    fields.push('updated_at = $updated_at');

    if (fields.length === 1) return this.findById(id); // only updated_at, skip

    this.run(
      `UPDATE channels SET ${fields.join(', ')} WHERE id = $id`,
      params
    );
    return this.findById(id);
  }

  /**
   * Upsert: create or update based on youtube_channel_id.
   * Returns the final row and whether it was newly created.
   * @param {import('../interfaces').ChannelInput} input
   * @returns {{ channel: import('../interfaces').ChannelRow, created: boolean }}
   */
  upsert(input) {
    const existing = this.findByYoutubeId(input.youtube_channel_id);
    if (existing) {
      const channel = this.update(existing.id, input);
      return { channel, created: false };
    }
    const channel = this.create(input);
    return { channel, created: true };
  }

  /**
   * Return channels that have at least one research session.
   * @returns {Array<import('../interfaces').ChannelRow & { session_count: number, last_session_at: string }>}
   */
  findWithSessionStats() {
    return this.all(
      `SELECT c.*,
              COUNT(s.id)  AS session_count,
              MAX(s.started_at) AS last_session_at
       FROM channels c
       LEFT JOIN research_sessions s ON s.channel_id = c.id
       GROUP BY c.id
       ORDER BY last_session_at DESC NULLS LAST`,
      {}
    );
  }
}

module.exports = { ChannelRepository };
