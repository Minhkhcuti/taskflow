package com.taskflow.auth.service;


import com.taskflow.auth.dto.RegisterRequest;
import com.taskflow.auth.dto.RegisterResponse;
import com.taskflow.common.exception.DuplicateEmailException;
import com.taskflow.user.entity.User;
import com.taskflow.user.repository.UserRepository;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final com.taskflow.auth.verification.RegistrationCodeService codes;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            com.taskflow.auth.verification.RegistrationCodeService codes
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.codes = codes;
    }

    @Transactional(noRollbackFor = com.taskflow.auth.verification.RegistrationCodeService.InvalidCode.class)
    public RegisterResponse register(RegisterRequest request) {

        String email = request.email();

        codes.consume(email, request.code());

        // 1. Check duplicate email
        if (userRepository.existsByEmail(email)) {
            throw new DuplicateEmailException();
        }

        // 2. Hash password
        String passwordHash =
                passwordEncoder.encode(request.password());

        // 3. Create user entity
        User user = new User(
                email,
                request.fullName(),
                passwordHash
        );

        user.verifyEmail();

        // 4. Persist user
        User savedUser;

        try {
            savedUser = userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {

            if (isDuplicateEmail(exception)) {
                throw new DuplicateEmailException();
            }

            throw exception;
        }

        // 5. Return response DTO
        return new RegisterResponse(
                savedUser.getId(),
                savedUser.getFullName(),
                savedUser.getEmail(),
                savedUser.getCreatedAt()
        );
    }

    private boolean isDuplicateEmail(Throwable exception) {

        Throwable cause = exception;

        while (cause != null) {

            if (cause instanceof ConstraintViolationException violation) {

                return "23505".equals(violation.getSQLState())
                        && "users_email_key".equals(
                            violation.getConstraintName()
                        );
            }

            cause = cause.getCause();
        }

        return false;
    }
}

