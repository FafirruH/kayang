<?php
declare(strict_types=1);

namespace App;

final class HttpException extends \RuntimeException
{
    public function __construct(
        string $message,
        public readonly int $status = 400,
        public readonly array $details = []
    ) {
        parent::__construct($message);
    }
}
