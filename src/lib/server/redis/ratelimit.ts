import { getConnection, safeKey } from ".";
import RateLimitingConfig from './rate.config.json'

const rateLimiterScript = `
  redis.call("ZREMRANGEBYSCORE", KEYS[1], 0, ARGV[1])
  redis.call("ZADD", KEYS[1], ARGV[2], ARGV[3])
  local count = redis.call("ZCARD", KEYS[1])
  local maxEntries = tonumber(ARGV[4])
  if count > maxEntries then
    redis.call("ZREMRANGEBYRANK", KEYS[1], 0, count - maxEntries - 1)
    count = redis.call("ZCARD", KEYS[1])
  end
  redis.call("EXPIRE", KEYS[1], ARGV[5])
  return count
`;

async function unsafeSWRateLimiter(
  key: string,
  limit: number,
  durationSeconds: number,
): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - durationSeconds * 1000;
  const member = `${now}:${Math.random().toString(36).slice(2)}`;
  const keepEntries = limit + 1;

  const count = await getConnection().eval(
    rateLimiterScript,
    1,
    key,
    windowStart,
    now,
    member,
    keepEntries,
    durationSeconds,
  );
  if (typeof count !== "number") {
    throw new Error("Unexpected Redis response from rate limiter");
  }

  return count <= limit;
}


export function loginAttemptRateLimitExceeded(login_id:string) {
    const key=safeKey(RateLimitingConfig.loginTryLimit.key_prefix,login_id);
    return unsafeSWRateLimiter(key,RateLimitingConfig.loginTryLimit.limit,RateLimitingConfig.loginTryLimit.duration);
}
type LimiterKey = keyof typeof RateLimitingConfig
/*
Sliding Window Based General Purpose Rate Limiting.
Gets setting from rate.config.json

limiter -> root keys of the rate.config.json
identifier -> Unique id ig. user ip, user id. etc...

ret
*/
export function slidingWindowGPRL(limiter:LimiterKey,identifier:string) {
    const config=RateLimitingConfig[limiter] as {
        limit:number,
        duration:number,
        key_prefix:string
    }
    const key=safeKey(config.key_prefix,identifier);
    return {
        isAllowed:()=>unsafeSWRateLimiter(key,config.limit,config.duration)
    }
}

/*
Sliding Window Based General Purpose Rate Limiting.
Gets setting from rate.config.json

limiter -> root keys of the rate.config.json
identifier -> Unique id ig. user ip, user id. etc...

ret
*/
export function resetSlidingWindowGPRL(limiter:LimiterKey,identifier:string) {
    const config=RateLimitingConfig[limiter] as {
        limit:number,
        duration:number,
        key_prefix:string
    }
    const key=safeKey(config.key_prefix,identifier);
    return {
        isAllowed:()=>unsafeSWRateLimiter(key,config.limit,config.duration)
    }
}





