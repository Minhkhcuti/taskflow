
package com.taskflow.user.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true,
            length = 254, updatable = false)
    private String email;

    @Column(name = "full_name", nullable = false, length = 100)
    private String fullName;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Column(name = "system_role", nullable = false, length = 12, insertable = false, updatable = false)
    private String systemRole;

    @Column(nullable = false, insertable = false, updatable = false)
    private boolean enabled;

    public String getSystemRole() { return systemRole; }
    public boolean isEnabled() { return enabled; }

    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;
    @Column(name = "google_subject", unique = true, length = 255)
    private String googleSubject;
    public void verifyEmail() { this.emailVerifiedAt = Instant.now(); }
    public void linkGoogle(String subject) { this.googleSubject = subject; }
    public String getGoogleSubject() { return googleSubject; }
    public Instant getEmailVerifiedAt() { return emailVerifiedAt; }

    @Column(name = "avatar_revision", length = 36)
    private String avatarRevision;
    public String getAvatarRevision() { return avatarRevision; }
    public void setAvatarRevision(String revision) { avatarRevision = revision; }

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected User() {
    }

    public User(String email, String fullName, String passwordHash) {
        this.email = email;
        this.fullName = fullName;
        this.passwordHash = passwordHash;
    }

    @PrePersist
    private void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    private void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public void updateFullName(String fullName) { this.fullName = fullName; }

    public void changePasswordHash(String passwordHash) { this.passwordHash = passwordHash; }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getFullName() {
        return fullName;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
