package com.taskflow.auth.verification;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

@Service
public class AuthRateLimit {
    private final JdbcClient jdbc;
    public AuthRateLimit(JdbcClient jdbc) { this.jdbc = jdbc; }
    static String digest(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void check(String purpose, String address, int maximum) {
        jdbc.sql("delete from auth_rate_limits where window_start < now()-interval '2 hours'").update();
        int hits = jdbc.sql("""
            insert into auth_rate_limits(bucket,window_start,hits) values (:key,now(),1)
            on conflict(bucket) do update set
            hits=case when auth_rate_limits.window_start < now()-interval '1 hour' then 1 else auth_rate_limits.hits+1 end,
            window_start=case when auth_rate_limits.window_start < now()-interval '1 hour' then now() else auth_rate_limits.window_start end
            returning hits
            """).param("key",purpose+":"+digest(address)).query(Integer.class).single();
        if (hits>maximum) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Too many authentication requests");
    }
}
